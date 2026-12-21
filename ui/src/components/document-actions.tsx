"use client"

import * as React from "react"
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  DownloadIcon,
  ExternalLinkIcon,
  LoaderCircleIcon,
  MessageCircleIcon,
  MoreHorizontalIcon,
  PanelRightOpenIcon,
  Trash2Icon,
} from "lucide-react"
import { toast } from "sonner"
import { useShell } from "@/components/app-shell"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { api, displayTitle, fileUrl, isArchived, type DocumentDto } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import { useLibrary } from "@/lib/store"
import { cn } from "cn"

/**
 * The ⋯ menu for one document, shared by library cards and the document panel.
 * Everyone can open, ask, view and download; only admins archive and delete.
 */
export function DocumentActionsMenu({
  doc,
  onOpen,
  onDeleted,
  triggerClassName,
}: {
  doc: DocumentDto
  /** Shown as the first item (library cards). */
  onOpen?: () => void
  onDeleted?: () => void
  triggerClassName?: string
}) {
  const { isAdmin } = useAuth()
  const { refresh } = useLibrary()
  const { scope, setScope, showChat, archiveOnly, setArchiveOnly } = useShell()
  const [confirmDelete, setConfirmDelete] = React.useState(false)
  const [deleting, setDeleting] = React.useState(false)
  const title = doc.status === "ready" ? displayTitle(doc) : doc.filename
  const archived = isArchived(doc)

  const askThis = () => {
    setScope({ id: doc.id, title })
    // An archived document is only searchable with "Archives only" on.
    setArchiveOnly(archived)
    showChat()
    toast.success("Questions now search only this document")
  }

  const toggleArchived = async () => {
    try {
      await api.setArchived(doc.id, !archived)
      toast.success(
        archived
          ? `Restored "${title}": it is searched again`
          : `Archived "${title}": searched only with "Archives only" on`
      )
      // Chat stays scoped to this document only if it is still in the searched pool.
      if (scope?.id === doc.id && !archived !== archiveOnly) setScope(null)
      void refresh()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const remove = async () => {
    setDeleting(true)
    try {
      await api.deleteDocument(doc.id)
      toast.success(`Deleted "${doc.filename}"`)
      if (scope?.id === doc.id) setScope(null)
      setConfirmDelete(false)
      onDeleted?.()
      void refresh()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Actions for "${title}"`}
              className={cn("rounded-[10px] text-muted-foreground", triggerClassName)}
            />
          }
        >
          <MoreHorizontalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {onOpen && (
            <DropdownMenuItem onClick={onOpen}>
              <PanelRightOpenIcon />
              Open
            </DropdownMenuItem>
          )}
          {doc.status === "ready" && (
            <DropdownMenuItem onClick={askThis}>
              <MessageCircleIcon />
              Ask this document
            </DropdownMenuItem>
          )}
          <DropdownMenuItem render={<a href={fileUrl(doc.id)} target="_blank" rel="noreferrer" />}>
            <ExternalLinkIcon />
            Open original in new tab
          </DropdownMenuItem>
          <DropdownMenuItem render={<a href={fileUrl(doc.id)} download={doc.filename} />}>
            <DownloadIcon />
            Download original
          </DropdownMenuItem>
          {isAdmin && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={toggleArchived}>
                {archived ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
                {archived ? "Restore from archive" : "Archive document"}
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => setConfirmDelete(true)}>
                <Trash2Icon />
                Delete document
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={confirmDelete} onOpenChange={(o) => !deleting && setConfirmDelete(o)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Delete this document?</DialogTitle>
            <DialogDescription>
              <span className="font-medium text-foreground">{title}</span> and its pages and passages will be removed
              for everyone. This can&apos;t be undone. To keep it out of search but recoverable, archive it instead.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={deleting} onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={deleting} onClick={remove}>
              {deleting && <LoaderCircleIcon className="animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
