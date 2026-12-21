"use client"

import * as React from "react"
import { MenuIcon, UploadIcon } from "lucide-react"
import { AppSidebar } from "@/components/app-sidebar"
import { ChatView } from "@/components/chat/chat-view"
import { IngestDialog } from "@/components/ingest-dialog"
import { LibraryView } from "@/components/library-view"
import { UsersView } from "@/components/users-view"
import { Logo } from "@/components/logo"
import { DocumentPanel } from "@/components/panels/document-panel"
import { Button } from "@/components/ui/button"
import { SidebarInset, SidebarProvider, useSidebar } from "@/components/ui/sidebar"
import { useAuth } from "@/lib/auth"
import { LibraryProvider, useConversations, type Conversation } from "@/lib/store"
import { APP_FULL_NAME, APP_NAME } from "@/lib/brand"
import { newId } from "@/lib/utils"
import { useIsMobile } from "@/hooks/use-mobile"
import { toast } from "sonner"
import { cn } from "cn"

export type DocTarget = {
  id: string
  page?: number
  /** Passage to mark on the page. */
  highlight?: string
  /** The line inside it that answers the question (marked strongly). */
  focus?: string
  from?: "library"
}
type Scope = { id: string; title: string } | null

export type View = "chat" | "library" | "users"

interface ShellActions {
  view: View
  openDocument: (t: DocTarget) => void
  openLibrary: (category?: string) => void
  showChat: () => void
  /** Admins only: user management. */
  showUsers: () => void
  /** Opens the ingest dialog (admins only; a no-op for officers). */
  openIngest: () => void
  /** Restrict chat retrieval to one document (null = all documents). */
  setScope: (scope: Scope) => void
  /** "Ask this document": a new chat limited to that document (closes the document on phones). */
  askDocument: (doc: { id: string; title: string; archived: boolean }) => void
  scope: Scope
  /** Ask a question in the current chat (used by "Ask this document" etc.). */
  askRef: React.RefObject<((q: string) => void) | null>
  /** true: write an answer from the passages; false: show the matching passages only. */
  generative: boolean
  setGenerative: (on: boolean) => void
  /** true: search archived documents only. Off by default and on every new chat. */
  archiveOnly: boolean
  setArchiveOnly: (on: boolean) => void
}

const ShellContext = React.createContext<ShellActions | null>(null)
export function useShell() {
  const ctx = React.useContext(ShellContext)
  if (!ctx) throw new Error("useShell must be used inside AppShell")
  return ctx
}

const GENERATIVE_KEY = "disha.generative.v1"
/** Key used before the rename to DISHA, still read so the choice carries over. */
const LEGACY_GENERATIVE_KEY = "sahayak.generative.v1"

export function AppShell() {
  const { user, isAdmin } = useAuth()
  const isMobile = useIsMobile()
  const { conversations, upsert, remove } = useConversations(user.id)
  const [chat, setChat] = React.useState<{ id: string; initial: Conversation | null }>({
    id: "initial",
    initial: null,
  })
  const [view, setView] = React.useState<View>("chat")
  const [libraryCategory, setLibraryCategory] = React.useState<string | undefined>()
  const [doc, setDoc] = React.useState<DocTarget | null>(null)
  const [expanded, setExpanded] = React.useState(false)
  const [ingestOpen, setIngestOpen] = React.useState(false)
  const [scope, setScope] = React.useState<Scope>(null)
  const askRef = React.useRef<((q: string) => void) | null>(null)
  const [generative, setGenerativeState] = React.useState(true)
  React.useEffect(() => {
    // localStorage only exists in the browser, so read after mount.
    const saved = localStorage.getItem(GENERATIVE_KEY) ?? localStorage.getItem(LEGACY_GENERATIVE_KEY)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved === "off") setGenerativeState(false)
  }, [])
  const [archiveOnly, setArchiveOnly] = React.useState(false)
  const setGenerative = React.useCallback((on: boolean) => {
    setGenerativeState(on)
    try {
      localStorage.setItem(GENERATIVE_KEY, on ? "on" : "off")
    } catch {
      // storage blocked: the choice just isn't remembered
    }
  }, [])

  const startNewChat = React.useCallback(() => {
    setChat({ id: newId(), initial: null })
    setScope(null)
    setArchiveOnly(false)
    setView("chat")
  }, [])

  const askDocument = React.useCallback(
    (d: { id: string; title: string; archived: boolean }) => {
      startNewChat()
      setScope({ id: d.id, title: d.title })
      // An archived document is only searchable with "Archives only" on.
      setArchiveOnly(d.archived)
      // On phones the document covers the chat: close it so the chat shows.
      if (isMobile) {
        setDoc(null)
        setExpanded(false)
      }
      toast.success(`New chat about "${d.title}"`)
    },
    [startNewChat, isMobile]
  )

  const actions = React.useMemo<ShellActions>(
    () => ({
      view,
      openDocument: (t) => setDoc(t),
      openLibrary: (category) => {
        setLibraryCategory(category)
        setView("library")
        setDoc(null)
        setExpanded(false)
      },
      showChat: () => setView("chat"),
      showUsers: () => {
        setView("users")
        setDoc(null)
        setExpanded(false)
      },
      openIngest: () => isAdmin && setIngestOpen(true),
      setScope,
      askDocument,
      scope,
      askRef,
      generative,
      setGenerative,
      archiveOnly,
      setArchiveOnly,
    }),
    [view, scope, generative, setGenerative, archiveOnly, isAdmin, askDocument]
  )


  return (
    <ShellContext.Provider value={actions}>
      <LibraryProvider>
        <SidebarProvider
          className="h-svh overflow-hidden"
          style={{ "--sidebar-width": "18.5rem", "--sidebar-width-icon": "4.75rem" } as React.CSSProperties}
        >
          <AppSidebar
            conversations={conversations}
            activeId={chat.id}
            onNewChat={startNewChat}
            onOpenConversation={(c) => {
              setChat({ id: c.id, initial: c })
              // The document limit belongs to the chat it was set in.
              setScope(null)
              setArchiveOnly(false)
              setView("chat")
            }}
            onDeleteConversation={(id) => {
              remove(id)
              if (id === chat.id) startNewChat()
            }}
          />
          <SidebarInset className="flex h-svh min-w-0 flex-col bg-background p-2.5 md:pl-0">
            <MobileHeader onIngest={isAdmin ? () => setIngestOpen(true) : undefined} />
            <div className="flex min-h-0 flex-1 overflow-hidden rounded-[22px] bg-card shadow-[0_0_0_1px_var(--border),0_10px_40px_rgba(13,23,51,0.05)]">
              <div className={cn("flex min-w-0 flex-1 flex-col", doc && expanded && "hidden", view !== "chat" && "hidden")}>
                <ChatView key={chat.id} chatId={chat.id} initial={chat.initial} onSave={upsert} />
              </div>
              {view === "library" && (
                <div className={cn("flex min-w-0 flex-1 flex-col", doc && expanded && "hidden")}>
                  <LibraryView key={libraryCategory ?? "all"} initialCategory={libraryCategory} compact={Boolean(doc)} />
                </div>
              )}
              {view === "users" && isAdmin && (
                <div className="flex min-w-0 flex-1 flex-col">
                  <UsersView />
                </div>
              )}
              {doc && view !== "users" && (
                <aside
                  className={cn(
                    "flex min-w-0 shrink-0 flex-col border-l bg-panel",
                    expanded ? "flex-1" : "w-[min(470px,44vw)]",
                    "max-md:fixed max-md:inset-0 max-md:z-40 max-md:w-full max-md:border-0"
                  )}
                >
                  <DocumentPanel
                    key={`${doc.id}:${doc.page ?? ""}:${doc.highlight ?? ""}`}
                    {...doc}
                    expanded={expanded}
                    onToggleExpand={() => setExpanded((e) => !e)}
                    onClose={() => {
                      setDoc(null)
                      setExpanded(false)
                    }}
                  />
                </aside>
              )}
            </div>
          </SidebarInset>
        </SidebarProvider>
        {isAdmin && <IngestDialog open={ingestOpen} onOpenChange={setIngestOpen} />}
      </LibraryProvider>
    </ShellContext.Provider>
  )
}

function MobileHeader({ onIngest }: { onIngest?: () => void }) {
  const { toggleSidebar } = useSidebar()
  return (
    <header className="flex items-center gap-2.5 pb-2.5 md:hidden">
      <Button variant="secondary" size="icon-lg" aria-label="Open menu" onClick={toggleSidebar} className="bg-card">
        <MenuIcon />
      </Button>
      <Logo size={30} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-serif text-[19px] leading-tight font-semibold">{APP_NAME}</span>
        <span className="truncate text-[11px] leading-tight text-muted-foreground">{APP_FULL_NAME}</span>
      </span>
      {onIngest && (
        <Button size="icon-lg" aria-label="Ingest documents" onClick={onIngest}>
          <UploadIcon />
        </Button>
      )}
    </header>
  )
}
