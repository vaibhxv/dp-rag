"use client"

import * as React from "react"
import {
  ArchiveIcon,
  ArrowUpIcon,
  BookOpenIcon,
  ChevronDownIcon,
  FileTextIcon,
  PaperclipIcon,
  SparklesIcon,
  SquareIcon,
} from "lucide-react"
import { useShell } from "@/components/app-shell"
import { useAuth } from "@/lib/auth"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { displayTitle, isArchived } from "@/lib/api"
import { useLibrary } from "@/lib/store"
import { cn } from "cn"

export function Composer({
  onSend,
  onStop,
  busy,
  large = false,
  placeholder = "Ask about any order, circular or notification",
}: {
  onSend: (text: string) => void
  onStop?: () => void
  busy: boolean
  large?: boolean
  placeholder?: string
}) {
  const { scope, setScope, openIngest, generative, setGenerative, archiveOnly, setArchiveOnly } = useShell()
  const { isAdmin } = useAuth()
  const { documents } = useLibrary()
  // The documents a question searches: active ones, or only archived ones.
  const ready = documents.filter((d) => d.status === "ready" && isArchived(d) === archiveOnly)
  const allLabel = archiveOnly ? `All ${ready.length} archived documents` : `All ${ready.length} documents`

  const toggleArchiveOnly = () => {
    const next = !archiveOnly
    setArchiveOnly(next)
    // A one-document scope only makes sense inside the pool being searched.
    const scoped = scope && documents.find((d) => d.id === scope.id)
    if (scoped && isArchived(scoped) !== next) setScope(null)
  }
  const [text, setText] = React.useState("")
  const ref = React.useRef<HTMLTextAreaElement>(null)

  React.useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`
  }, [text])

  const submit = () => {
    if (!text.trim() || busy) return
    onSend(text)
    setText("")
  }

  return (
    <div className="flex flex-col gap-2.5">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
        className={cn(
          "flex flex-col gap-2.5 rounded-[22px] border border-input bg-card py-3 pr-3 pl-[18px] shadow-[0_10px_30px_rgba(13,23,51,0.07)] transition-shadow focus-within:border-ring focus-within:shadow-[0_14px_40px_rgba(28,58,148,0.12)]",
          large && "rounded-[26px] pt-4 pl-[22px]",
          archiveOnly && "border-gold-line focus-within:border-gold"
        )}
      >
        <label htmlFor="composer" className="sr-only">
          Ask a question
        </label>
        <textarea
          id="composer"
          ref={ref}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              submit()
            }
          }}
          placeholder={placeholder}
          className={cn(
            "min-h-7 resize-none bg-transparent text-base outline-none placeholder:text-muted-foreground",
            large && "min-h-8 text-lg"
          )}
        />
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  className="inline-flex h-8 max-w-[45%] items-center gap-1.5 rounded-full border bg-secondary px-3 text-xs font-medium text-ink-2 hover:border-primary/30 max-sm:max-w-full"
                />
              }
            >
              {scope ? (
                <FileTextIcon className="size-3.5 shrink-0" />
              ) : archiveOnly ? (
                <ArchiveIcon className="size-3.5 shrink-0" />
              ) : (
                <BookOpenIcon className="size-3.5 shrink-0" />
              )}
              <span className="truncate">{scope ? scope.title : allLabel}</span>
              <ChevronDownIcon className="size-3.5 shrink-0" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-80 w-80">
              <DropdownMenuItem onClick={() => setScope(null)}>
                {archiveOnly ? <ArchiveIcon /> : <BookOpenIcon />}
                {allLabel}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {/* Base UI menus require a label to sit inside a group. */}
              <DropdownMenuGroup>
                <DropdownMenuLabel>{archiveOnly ? "Only one archived document" : "Only one document"}</DropdownMenuLabel>
                {ready.map((d) => (
                  <DropdownMenuItem key={d.id} onClick={() => setScope({ id: d.id, title: displayTitle(d) })}>
                    <FileTextIcon />
                    <span className="truncate">{displayTitle(d)}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          {isAdmin && (
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Add documents"
              onClick={openIngest}
              className="size-8 rounded-full"
            >
              <PaperclipIcon />
            </Button>
          )}
          <PillSwitch
            on={generative}
            onToggle={() => setGenerative(!generative)}
            icon={<SparklesIcon className="size-3.5 shrink-0" />}
            label="AI answer"
            hint={
              generative
                ? "On: writes a short answer from the documents, with references. Turn off to see only the matching document pages."
                : "Off: shows only the matching document pages, no written answer. Turn on for a short answer with references."
            }
          />
          <PillSwitch
            on={archiveOnly}
            onToggle={toggleArchiveOnly}
            tone="gold"
            icon={<ArchiveIcon className="size-3.5 shrink-0" />}
            label="Archives only"
            hint={
              archiveOnly
                ? "On: searches only archived documents. Turn off to search the active library again."
                : "Off: archived documents are left out of search. Turn on to search only the archive."
            }
          />
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-xs text-muted-foreground xl:inline">Enter to send</span>
            {busy && onStop ? (
              <Button type="button" variant="secondary" aria-label="Stop" onClick={onStop} className="size-10 rounded-[14px] border">
                <SquareIcon className="fill-current" />
              </Button>
            ) : (
              <Button
                type="submit"
                aria-label="Send"
                disabled={!text.trim() || busy}
                className={cn(
                  "size-10 rounded-[14px] shadow-[0_6px_16px_rgba(28,58,148,0.3)] disabled:shadow-none",
                  large && "size-11 rounded-[15px]"
                )}
              >
                <ArrowUpIcon className="size-[18px]" />
              </Button>
            )}
          </div>
        </div>
      </form>
      {!large && (
        <p className="text-center text-xs text-muted-foreground">
          {archiveOnly && "Searching archived documents only. "}
          {generative
            ? "Answers come only from ingested documents. Check the cited page before acting on it."
            : "AI answers are off: showing the matching document pages only."}
        </p>
      )}
    </div>
  )
}

/** A pill-shaped on/off switch with a tooltip explaining both states. */
function PillSwitch({
  on,
  onToggle,
  icon,
  label,
  hint,
  tone = "primary",
}: {
  on: boolean
  onToggle: () => void
  icon: React.ReactNode
  label: string
  hint: string
  tone?: "primary" | "gold"
}) {
  const gold = tone === "gold"
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            role="switch"
            aria-checked={on}
            onClick={onToggle}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors select-none",
              !on && "bg-secondary text-ink-2 hover:border-primary/30",
              on && !gold && "border-primary/25 bg-accent text-primary",
              on && gold && "border-gold-line bg-gold-soft text-gold-ink"
            )}
          />
        }
      >
        {icon}
        <span>{label}</span>
        <span
          aria-hidden
          className={cn(
            "relative ml-0.5 inline-flex h-3.5 w-6 shrink-0 items-center rounded-full transition-colors",
            on ? (gold ? "bg-gold" : "bg-primary") : "bg-input"
          )}
        >
          <span
            className={cn(
              "size-2.5 rounded-full bg-white shadow-sm transition-transform",
              on ? "translate-x-3" : "translate-x-0.5"
            )}
          />
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-64">{hint}</TooltipContent>
    </Tooltip>
  )
}
