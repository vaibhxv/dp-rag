"use client"

import * as React from "react"
import { ArchiveIcon, SearchIcon, UploadIcon } from "lucide-react"
import { useShell } from "@/components/app-shell"
import { DocumentActionsMenu } from "@/components/document-actions"
import { progressFraction } from "@/components/panels/status-badge"
import { displayTitle, isArchived, thumbnailUrl, type DocumentDto } from "@/lib/api"
import { CATEGORIES, categoryMeta } from "@/lib/categories"
import { useAuth } from "@/lib/auth"
import { useLibrary } from "@/lib/store"
import { cn } from "cn"

type Filter =
  | { kind: "all" }
  | { kind: "category"; value: string }
  | { kind: "scanned" }
  | { kind: "archived" }

export function LibraryView({ initialCategory }: { initialCategory?: string; compact?: boolean }) {
  const { documents: all } = useLibrary()
  const { openDocument, openIngest } = useShell()
  const { isAdmin } = useAuth()
  const [query, setQuery] = React.useState("")
  const [filter, setFilter] = React.useState<Filter>(
    initialCategory ? { kind: "category", value: initialCategory } : { kind: "all" }
  )

  // Archived documents only appear under the Archived filter.
  const documents = all.filter((d) => !isArchived(d))
  const archived = all.filter(isArchived)
  const pages = documents.reduce((n, d) => n + d.pageCount, 0)
  const q = query.trim().toLowerCase()
  const visible = (filter.kind === "archived" ? archived : documents).filter((d) => {
    if (q && ![d.title, d.filename, d.summary, d.category].some((s) => s.toLowerCase().includes(q))) return false
    if (filter.kind === "scanned") return d.ocrPageCount > 0
    if (filter.kind === "category") return d.category === filter.value
    return true
  })
  const same = (a: Filter) => JSON.stringify(a) === JSON.stringify(filter)

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex flex-col gap-6 px-6 py-8 max-sm:gap-4 max-sm:px-4 max-sm:py-5 sm:px-9">
        <header className="flex flex-wrap items-end gap-4 max-sm:gap-3">
          <div className="min-w-[260px] flex-1 max-sm:min-w-0">
            <div className="text-xs font-semibold tracking-[0.1em] text-gold-ink uppercase">Library</div>
            <h1 className="mt-1 font-serif text-[40px] leading-[1.1] font-medium tracking-[-0.02em] max-sm:text-[28px]">
              {documents.length} documents, {pages} pages
            </h1>
            <p className="mt-1.5 max-w-[620px] text-ink-2/90 max-sm:text-sm">
              Originals are kept on this server. Titles, summaries and categories were written by the local model at
              ingestion.
              {archived.length > 0 &&
                ` ${archived.length} archived document${archived.length === 1 ? " is" : "s are"} left out of search unless "Archives only" is on.`}
            </p>
          </div>
          <label className="flex h-[46px] w-[340px] max-w-full items-center max-sm:w-full gap-2.5 rounded-[14px] border border-input bg-card px-4 text-muted-foreground focus-within:border-ring">
            <SearchIcon className="size-[17px]" />
            <span className="sr-only">Search the library</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles, files, summaries"
              className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-sm"
            />
          </label>
        </header>

        {/* Phones: one row that scrolls sideways instead of three rows of chips. */}
        <div className="flex flex-wrap items-center gap-2 max-sm:-mx-4 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:px-4 max-sm:pb-1 max-sm:[scrollbar-width:none]">
          <Chip active={same({ kind: "all" })} onClick={() => setFilter({ kind: "all" })}>
            All · {documents.length}
          </Chip>
          {CATEGORIES.map((c) => {
            const count = documents.filter((d) => d.category === c.key).length
            if (!count) return null
            const f: Filter = { kind: "category", value: c.key }
            return (
              <Chip key={c.key} active={same(f)} onClick={() => setFilter(f)}>
                <span className="size-2 rounded-[3px]" style={{ background: c.color }} />
                {c.label} · {count}
              </Chip>
            )
          })}
          <span className="mx-1 h-6 w-px shrink-0 bg-border" />
          <Chip active={same({ kind: "scanned" })} onClick={() => setFilter({ kind: "scanned" })} gold>
            Scanned · {documents.filter((d) => d.ocrPageCount > 0).length}
          </Chip>
          {(archived.length > 0 || filter.kind === "archived") && (
            <Chip active={same({ kind: "archived" })} onClick={() => setFilter({ kind: "archived" })}>
              <ArchiveIcon className="size-3.5" />
              Archived · {archived.length}
            </Chip>
          )}
        </div>

        <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-[18px] max-sm:grid-cols-1 max-sm:gap-2.5">
          {isAdmin && (
          <button
            onClick={openIngest}
            className="flex min-h-[290px] flex-col items-center justify-center gap-2.5 rounded-[20px] border-[1.5px] border-dashed border-[#B9C6E4] bg-[#F7F9FF] p-6 text-center transition-colors hover:border-primary hover:bg-accent max-sm:min-h-0 max-sm:flex-row max-sm:justify-start max-sm:gap-3 max-sm:rounded-2xl max-sm:p-3 max-sm:text-left"
          >
            <span className="flex size-[52px] shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-[0_8px_20px_rgba(28,58,148,0.25)] max-sm:size-10 max-sm:rounded-xl">
              <UploadIcon className="size-[22px] max-sm:size-[18px]" />
            </span>
            <span className="font-serif text-xl font-medium max-sm:text-[17px]">Add documents</span>
            <span className="text-[13px] text-muted-foreground max-sm:hidden">Drop PDFs, Word or text files. Scanned pages are read with OCR.</span>
          </button>
          )}
          {visible.map((d) => (
            <DocCard key={d.id} doc={d} onOpen={() => openDocument({ id: d.id, from: "library" })} />
          ))}
        </div>
        {visible.length === 0 && (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {filter.kind === "archived" && !q
              ? isAdmin
                ? "Nothing is archived. Archive a document from its ⋯ menu to keep it out of search."
                : "Nothing is archived."
              : "No documents match."}
          </p>
        )}
      </div>
    </div>
  )
}

function Chip({
  active,
  gold,
  onClick,
  children,
}: {
  active: boolean
  gold?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-[13px] whitespace-nowrap transition-colors",
        active
          ? "border-navy-ink bg-navy-ink font-medium text-white"
          : gold
            ? "border-gold-line bg-gold-soft text-gold-ink hover:border-gold"
            : "bg-card text-ink-2 hover:border-primary/40"
      )}
    >
      {children}
    </button>
  )
}

/** Added in the last two hours: worth a "New" badge. */
const isNew = (iso: string | null) => !!iso && Date.now() - new Date(iso).getTime() < 2 * 3600_000

function DocCard({ doc, onOpen }: { doc: DocumentDto; onOpen: () => void }) {
  const cat = categoryMeta(doc.category)
  // Scanned pages render faithfully; text-only PDFs can come out blank without
  // their fonts on the server, so those get a drawn page instead.
  const [thumbOk, setThumbOk] = React.useState(doc.mimeType === "application/pdf" && doc.ocrPageCount > 0)
  const pending = doc.status === "queued" || doc.status === "processing"

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-[20px] border bg-card max-sm:rounded-2xl shadow-[0_1px_2px_rgba(13,23,51,0.04)] transition-all hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-[0_14px_34px_rgba(13,23,51,0.09)]">
    <button onClick={onOpen} className="flex flex-1 flex-col text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 max-sm:flex-row">
      <span
        className={cn(
          "relative flex h-[132px] items-end justify-center overflow-hidden max-sm:h-auto max-sm:w-[72px] max-sm:shrink-0 max-sm:items-center",
          doc.ocrPageCount > 0 ? "bg-[#F3F1EA]" : "bg-[#EEF2FA]"
        )}
      >
        {thumbOk && doc.status === "ready" ? (
          // eslint-disable-next-line @next/next/no-img-element -- served by the API, already sized
          <img
            src={thumbnailUrl(doc.id)}
            alt=""
            loading="lazy"
            onError={() => setThumbOk(false)}
            className="h-[112px] w-[118px] rounded-t object-cover object-top shadow-[0_6px_16px_rgba(13,23,51,0.12)] transition-transform group-hover:-translate-y-1 max-sm:h-[68px] max-sm:w-[50px] max-sm:rounded-[3px] max-sm:group-hover:translate-y-0"
          />
        ) : (
          <span className="flex h-[112px] w-[118px] flex-col gap-[5px] rounded-t bg-card px-3.5 pt-4 shadow-[0_6px_16px_rgba(13,23,51,0.1)] max-sm:h-[68px] max-sm:w-[50px] max-sm:gap-[3px] max-sm:rounded-[3px] max-sm:px-2 max-sm:pt-2.5">
            <span className="h-[5px] w-3/5 rounded-sm opacity-60" style={{ background: cat.color }} />
            {[100, 80, 100, 70].map((w, i) => (
              <span key={i} className="h-[3px] rounded-sm bg-[#E8ECF3]" style={{ width: `${w}%` }} />
            ))}
          </span>
        )}
        <span className="absolute top-3 left-3 flex gap-1.5 max-sm:hidden">
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[11px] font-semibold",
            doc.ocrPageCount > 0 ? "bg-gold-soft text-gold-ink" : "bg-card text-ink-2 shadow-[0_0_0_1px_var(--border)]"
          )}
        >
          {doc.ocrPageCount > 0 ? "OCR" : "Digital"}
        </span>
        {isArchived(doc) ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-navy-ink px-2 py-0.5 text-[11px] font-semibold text-white">
            <ArchiveIcon className="size-3" />
            Archived
          </span>
        ) : (
          isNew(doc.processedAt) && (
            <span className="rounded-full bg-ok px-2 py-0.5 text-[11px] font-semibold text-white">New</span>
          )
        )}
        </span>
      </span>
      <span className="h-[3px] max-sm:h-auto max-sm:w-[3px] max-sm:shrink-0" style={{ background: cat.color }} />
      <span className="flex min-w-0 flex-col gap-1.5 px-4 pt-3.5 pb-4 max-sm:flex-1 max-sm:gap-1 max-sm:py-3 max-sm:pr-11 max-sm:pl-3">
        <span className="line-clamp-3 font-serif text-[17px] leading-[1.25] font-semibold max-sm:line-clamp-2 max-sm:text-[15.5px]">
          {doc.status === "ready" ? displayTitle(doc) : doc.filename}
        </span>
        <span className="truncate text-xs text-muted-foreground">
          <span className="sm:hidden">
            {doc.ocrPageCount > 0 ? "OCR · " : ""}
            {isArchived(doc) ? "Archived · " : isNew(doc.processedAt) ? "New · " : ""}
          </span>
          {doc.filename}
          {doc.pageCount > 0 && ` · ${doc.pageCount} page${doc.pageCount === 1 ? "" : "s"}`}
          {doc.chunkCount > 0 && ` · ${doc.chunkCount} passages`}
        </span>
        {pending ? (
          <span className="flex flex-col gap-1.5 pt-1">
            <span className="text-xs font-medium text-primary">{doc.progress || "Waiting in queue"}</span>
            <span className="h-[5px] rounded-full bg-accent">
              <span className="block h-[5px] rounded-full bg-primary transition-[width] duration-700" style={{ width: `${Math.max(4, progressFraction(doc) * 100)}%` }} />
            </span>
          </span>
        ) : doc.status === "failed" ? (
          <span className="text-xs text-crimson">Failed: {doc.error}</span>
        ) : (
          doc.summary && <span className="line-clamp-2 text-[13px] leading-[1.45] text-ink-2 max-sm:text-[12.5px]">{doc.summary}</span>
        )}
      </span>
    </button>
      <DocumentActionsMenu
        doc={doc}
        onOpen={onOpen}
        triggerClassName="absolute top-2 right-2 size-8 bg-card/90 shadow-[0_0_0_1px_var(--border)] backdrop-blur hover:bg-card"
      />
    </div>
  )
}
