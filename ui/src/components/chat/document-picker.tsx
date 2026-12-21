"use client"

import * as React from "react"
import { Popover } from "@base-ui/react/popover"
import { ArchiveIcon, BookOpenIcon, CheckIcon, ChevronDownIcon, FileTextIcon, SearchIcon, XIcon } from "lucide-react"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { useIsMobile } from "@/hooks/use-mobile"
import { displayTitle, type DocumentDto } from "@/lib/api"
import { categoryMeta } from "@/lib/categories"
import { cn } from "cn"

type Scope = { id: string; title: string } | null

/** How many matches to render; the rest are reached by typing more. */
const MAX_RESULTS = 150

const norm = (s: string) => s.toLowerCase().normalize("NFKD")

/**
 * Every typed word must appear in the title, file name or category. Titles
 * that start with the query rank first, then title matches, then the rest.
 */
export function filterDocuments(docs: DocumentDto[], query: string) {
  const words = norm(query).split(/\s+/).filter(Boolean)
  if (!words.length) return docs
  const q = norm(query.trim())
  return docs
    .map((d) => {
      const title = norm(displayTitle(d))
      const hay = `${title} ${norm(d.filename)} ${norm(d.category)}`
      if (!words.every((w) => hay.includes(w))) return null
      const rank = title.startsWith(q) ? 0 : words.every((w) => title.includes(w)) ? 1 : 2
      return { d, rank }
    })
    .filter((x): x is { d: DocumentDto; rank: number } => x !== null)
    .sort((a, b) => a.rank - b.rank)
    .map((x) => x.d)
}

/**
 * The composer's "which documents" control: all of them, or one picked by
 * typing. A popover on wide screens, a full-screen sheet on phones (where the
 * keyboard would squeeze a popover).
 */
export function DocumentPicker({
  documents,
  scope,
  onChange,
  allLabel,
  archiveOnly,
  className,
}: {
  documents: DocumentDto[]
  scope: Scope
  onChange: (scope: Scope) => void
  allLabel: string
  archiveOnly: boolean
  className?: string
}) {
  const isMobile = useIsMobile()
  const [open, setOpen] = React.useState(false)
  const pick = (s: Scope) => {
    onChange(s)
    setOpen(false)
  }

  const triggerContent = (
    <>
      {scope ? (
        <FileTextIcon className="size-3.5 shrink-0" />
      ) : archiveOnly ? (
        <ArchiveIcon className="size-3.5 shrink-0" />
      ) : (
        <BookOpenIcon className="size-3.5 shrink-0" />
      )}
      <span className="truncate">{scope ? scope.title : allLabel}</span>
      <ChevronDownIcon className="size-3.5 shrink-0" />
    </>
  )
  const triggerClass = cn(
    "inline-flex h-8 min-w-0 items-center gap-1.5 rounded-full border bg-secondary px-3 text-xs font-medium text-ink-2 hover:border-primary/30",
    scope && "border-primary/25 bg-accent text-primary",
    className
  )
  const list = (
    <PickerList documents={documents} scope={scope} onPick={pick} allLabel={allLabel} archiveOnly={archiveOnly} />
  )

  if (isMobile) {
    return (
      <>
        <button type="button" className={triggerClass} onClick={() => setOpen(true)} aria-haspopup="dialog">
          {triggerContent}
        </button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent
            showCloseButton={false}
            className="top-0 left-0 flex h-[100dvh] max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none p-0 sm:max-w-none"
          >
            <div className="flex items-center gap-2 border-b px-4 py-3">
              <DialogTitle className="flex-1 font-serif text-lg">
                {archiveOnly ? "Search archived documents" : "Search which documents"}
              </DialogTitle>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted"
              >
                <XIcon className="size-5" />
              </button>
            </div>
            {list}
          </DialogContent>
        </Dialog>
      </>
    )
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger render={<button type="button" className={triggerClass} />}>{triggerContent}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" align="start" sideOffset={8} collisionPadding={12} className="z-50">
          <Popover.Popup
            className="flex max-h-[min(460px,var(--available-height))] w-[min(420px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl bg-popover text-popover-foreground shadow-[0_18px_50px_rgba(13,23,51,0.18)] ring-1 ring-foreground/10 outline-none data-closed:animate-out data-closed:fade-out-0 data-open:animate-in data-open:fade-in-0"
          >
            {list}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

function PickerList({
  documents,
  scope,
  onPick,
  allLabel,
  archiveOnly,
}: {
  documents: DocumentDto[]
  scope: Scope
  onPick: (s: Scope) => void
  allLabel: string
  archiveOnly: boolean
}) {
  const [query, setQuery] = React.useState("")
  const [active, setActive] = React.useState(0)
  const input = React.useRef<HTMLInputElement>(null)
  const listRef = React.useRef<HTMLDivElement>(null)
  const matches = React.useMemo(() => filterDocuments(documents, query), [documents, query])
  const shown = matches.slice(0, MAX_RESULTS)
  const searching = query.trim().length > 0
  // Row 0 is "All documents" unless the user is searching.
  const rows: Scope[] = [...(searching ? [] : [null]), ...shown.map((d) => ({ id: d.id, title: displayTitle(d) }))]

  React.useEffect(() => {
    // Focus the search box as soon as the picker opens: typing is the point.
    const t = setTimeout(() => input.current?.focus(), 30)
    return () => clearTimeout(t)
  }, [])

  React.useEffect(() => {
    listRef.current?.querySelector(`[data-row="${active}"]`)?.scrollIntoView({ block: "nearest" })
  }, [active])

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault()
      setActive((a) => Math.min(a + 1, rows.length - 1))
    } else if (e.key === "ArrowUp") {
      e.preventDefault()
      setActive((a) => Math.max(a - 1, 0))
    } else if (e.key === "Enter") {
      e.preventDefault()
      if (rows.length) onPick(rows[Math.min(active, rows.length - 1)] ?? null)
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <label className="flex items-center gap-2.5 border-b px-4 py-3 text-muted-foreground">
        <SearchIcon className="size-4 shrink-0" />
        <span className="sr-only">Search documents</span>
        <input
          ref={input}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={onKeyDown}
          placeholder={`Type a title, file or category (${documents.length})`}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          role="combobox"
          aria-expanded
          aria-controls="document-picker-list"
          aria-activedescendant={rows.length ? `document-picker-row-${active}` : undefined}
          className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground md:text-sm"
        />
        {query && (
          <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="rounded-full p-1 hover:bg-muted">
            <XIcon className="size-3.5" />
          </button>
        )}
      </label>
      <div ref={listRef} id="document-picker-list" role="listbox" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
        {rows.map((row, i) => {
          const doc = row && documents.find((d) => d.id === row.id)
          const selected = row ? scope?.id === row.id : !scope
          return (
            <button
              type="button"
              key={row?.id ?? "all"}
              id={`document-picker-row-${i}`}
              data-row={i}
              role="option"
              aria-selected={selected}
              onMouseMove={() => setActive(i)}
              onClick={() => onPick(row)}
              className={cn(
                "flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left",
                i === active && "bg-accent",
                !row && "mb-1"
              )}
            >
              {row ? (
                <FileTextIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              ) : archiveOnly ? (
                <ArchiveIcon className="mt-0.5 size-4 shrink-0 text-primary" />
              ) : (
                <BookOpenIcon className="mt-0.5 size-4 shrink-0 text-primary" />
              )}
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={cn("text-sm leading-snug", !row && "font-semibold")}>{row ? <Highlight text={row.title} query={query} /> : allLabel}</span>
                {doc && (
                  <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="size-1.5 shrink-0 rounded-[2px]" style={{ background: categoryMeta(doc.category).color }} />
                    <span className="truncate">
                      {doc.category || "Uncategorised"} · {doc.filename}
                    </span>
                  </span>
                )}
              </span>
              {selected && <CheckIcon className="mt-0.5 size-4 shrink-0 text-primary" />}
            </button>
          )
        })}
        {searching && matches.length === 0 && (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">No document matches “{query.trim()}”.</p>
        )}
        {matches.length > shown.length && (
          <p className="px-3 py-2 text-center text-xs text-muted-foreground">
            Showing {shown.length} of {matches.length}. Keep typing to narrow it down.
          </p>
        )}
      </div>
    </div>
  )
}

/** Marks the typed words inside a title. */
function Highlight({ text, query }: { text: string; query: string }) {
  const words = query.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
  if (!words.length) return <>{text}</>
  const parts = text.split(new RegExp(`(${words.join("|")})`, "gi"))
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <mark key={i} className="rounded-[3px] bg-highlight px-0.5 text-foreground">
            {p}
          </mark>
        ) : (
          p
        )
      )}
    </>
  )
}
