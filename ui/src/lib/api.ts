import type { UIMessage } from "ai"

/**
 * Same origin as the UI: Next rewrites /api/* to the NestJS API (next.config.ts),
 * so the session cookie is first-party and port 4000 never has to be public.
 */
export const API_URL = "/api"

export type Role = "admin" | "officer"

export interface UserDto {
  id: string
  username: string
  name: string
  role: Role
  disabled: boolean
  createdAt: string
  lastLoginAt: string | null
}

/** Session expired or signed out elsewhere: go to the login page, then come back. */
export function redirectToLogin() {
  if (typeof window === "undefined" || window.location.pathname.startsWith("/login")) return
  const next = window.location.pathname + window.location.search
  // Full reload on purpose: drops all in-memory state of the old session.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/login?next=${encodeURIComponent(next)}`)
}

export type DocumentStatus = "queued" | "processing" | "ready" | "failed"

export interface DocumentDto {
  id: string
  filename: string
  mimeType: string
  sizeBytes: number
  sha256: string
  pageCount: number
  ocrPageCount: number
  ocrConfidence: number | null
  chunkCount: number
  status: DocumentStatus
  progress: string
  error: string
  title: string
  summary: string
  category: string
  questions: string[]
  uploadedAt: string
  processedAt: string | null
  /** Set when archived: kept, but searched only with "Archives only" on. */
  archivedAt: string | null
}

export interface PageDto {
  page: number
  text: string
  ocr: boolean
  ocrConfidence: number | null
}

export interface Passage {
  id: string
  documentId: string
  filename: string
  title: string
  page: number
  chunkIndex: number
  text: string
  ocr: boolean
  score: number | null
}

export interface Health {
  status: "ok" | "degraded"
  weaviate: boolean
  ollama: boolean
  model: string
  stats: { documents: number; pages: number; chunks: number; pending: number; archived: number }
}

/** Custom data parts streamed by POST /chat (see api/src/chat). */
export type ChatData = {
  /** covered=false: best passage was below the relevance threshold, so the LLM was not asked. */
  sources: {
    passages: Passage[]
    mode: string
    relevance?: number
    covered?: boolean
    /** false: generative answers were off, so the reply is the passages only (no text). */
    generate?: boolean
    /** The query the passages were searched with (English for Hinglish questions). */
    query?: string
  }
  meta: { tookMs: number; model: string; mode: string }
  status: { step: "retrieving" | "generating" }
}
export type ChatMessage = UIMessage<never, ChatData>

export type UploadResult =
  | { ok: true; document: DocumentDto }
  | {
      ok: false
      filename: string
      error: string
      /** Set when the same file is already in the library. */
      duplicateOf?: { id: string; title: string; filename: string }
    }

async function json<T>(res: Response): Promise<T> {
  if (res.status === 401) redirectToLogin()
  if (!res.ok) throw new Error(await errorMessage(res))
  return (await res.json()) as T
}

export const api = {
  health: () => fetch(`${API_URL}/health`, { cache: "no-store" }).then((r) => json<Health>(r)),
  listDocuments: () =>
    fetch(`${API_URL}/documents`, { cache: "no-store" }).then((r) => json<DocumentDto[]>(r)),
  pages: (id: string) => fetch(`${API_URL}/documents/${id}/pages`).then((r) => json<PageDto[]>(r)),
  upload: (files: File[]) => {
    const body = new FormData()
    for (const f of files) body.append("files", f)
    return fetch(`${API_URL}/documents`, { method: "POST", body }).then((r) =>
      json<{ results: UploadResult[] }>(r)
    )
  },
  setArchived: (id: string, archived: boolean) =>
    fetch(`${API_URL}/documents/${id}/${archived ? "archive" : "unarchive"}`, { method: "POST" }).then((r) =>
      json<DocumentDto>(r)
    ),
  deleteDocument: (id: string) => fetch(`${API_URL}/documents/${id}`, { method: "DELETE" }).then(noContent),

  /* Auth */
  me: () => fetch(`${API_URL}/auth/me`, { cache: "no-store" }).then((r) => json<UserDto>(r)),
  login: (username: string, password: string) =>
    fetch(`${API_URL}/auth/login`, jsonInit("POST", { username, password })).then(async (r) => {
      // 401 here means wrong credentials, not an expired session: no redirect.
      if (!r.ok) throw new Error(await errorMessage(r))
      return (await r.json()) as UserDto
    }),
  logout: () => fetch(`${API_URL}/auth/logout`, { method: "POST" }),
  changePassword: (currentPassword: string, newPassword: string) =>
    fetch(`${API_URL}/auth/password`, jsonInit("POST", { currentPassword, newPassword })).then(noContent),

  /* Users (admin) */
  listUsers: () => fetch(`${API_URL}/users`, { cache: "no-store" }).then((r) => json<UserDto[]>(r)),
  createUser: (u: { username: string; name: string; role: Role; password: string }) =>
    fetch(`${API_URL}/users`, jsonInit("POST", u)).then((r) => json<UserDto>(r)),
  updateUser: (id: string, patch: Partial<{ name: string; role: Role; disabled: boolean; password: string }>) =>
    fetch(`${API_URL}/users/${id}`, jsonInit("PATCH", patch)).then((r) => json<UserDto>(r)),
  deleteUser: (id: string) => fetch(`${API_URL}/users/${id}`, { method: "DELETE" }).then(noContent),
}

function jsonInit(method: string, body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
}

async function errorMessage(res: Response) {
  try {
    const body = (await res.json()) as { message?: string | string[] }
    if (body.message) return Array.isArray(body.message) ? body.message.join(", ") : body.message
  } catch {
    // not JSON
  }
  return `${res.status} ${res.statusText}`
}

async function noContent(res: Response) {
  if (res.status === 401) redirectToLogin()
  if (!res.ok) throw new Error(await errorMessage(res))
}

export const thumbnailUrl = (id: string) => `${API_URL}/documents/${id}/thumbnail`

export const fileUrl = (id: string, page?: number) =>
  `${API_URL}/documents/${id}/file${page ? `#page=${page}` : ""}`

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`
  return `${(n / 1024 / 1024).toFixed(1)} MB`
}

export const isArchived = (d: Pick<DocumentDto, "archivedAt">) => Boolean(d.archivedAt)

export const displayTitle = (d: Pick<DocumentDto, "title" | "filename">) =>
  d.title || d.filename.replace(/\.[^.]+$/, "")

export const shortName = (filename: string) => filename.replace(/\.[^.]+$/, "")
