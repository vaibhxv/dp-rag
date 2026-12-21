"use client"

import * as React from "react"
import { ChevronsUpDownIcon, KeyRoundIcon, LoaderCircleIcon, LogOutIcon } from "lucide-react"
import { toast } from "sonner"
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
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api } from "@/lib/api"
import { useAuth } from "@/lib/auth"

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("")

export const roleLabel = (role: string) => (role === "admin" ? "Admin" : "Officer")

/** Sidebar footer: who is signed in, change password, sign out. */
export function AccountMenu() {
  const { user, logout } = useAuth()
  const [pwOpen, setPwOpen] = React.useState(false)

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <button className="flex w-full items-center gap-2.5 rounded-[14px] border bg-card px-2.5 py-2 text-left transition-colors hover:border-primary/30 group-data-[collapsible=icon]:size-11 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0" />
          }
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-navy-ink text-xs font-semibold text-white">
            {initials(user.name) || "?"}
          </span>
          <span className="flex min-w-0 flex-1 flex-col group-data-[collapsible=icon]:hidden">
            <span className="truncate text-[13px] font-semibold">{user.name}</span>
            <span className="truncate text-[11px] text-muted-foreground">
              {roleLabel(user.role)} · {user.username}
            </span>
          </span>
          <ChevronsUpDownIcon className="size-4 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="top" className="w-60">
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              Signed in as <span className="font-semibold text-foreground">{user.username}</span>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setPwOpen(true)}>
            <KeyRoundIcon />
            Change password
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => void logout()}>
            <LogOutIcon />
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ChangePasswordDialog open={pwOpen} onOpenChange={setPwOpen} />
    </>
  )
}

function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [current, setCurrent] = React.useState("")
  const [next, setNext] = React.useState("")
  const [confirm, setConfirm] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const reset = () => {
    setCurrent("")
    setNext("")
    setConfirm("")
    setError(null)
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (next !== confirm) {
      setError("The new passwords don't match")
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.changePassword(current, next)
      toast.success("Password changed. Other devices have been signed out.")
      reset()
      onOpenChange(false)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) reset()
        onOpenChange(o)
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Change password</DialogTitle>
            <DialogDescription>At least 10 characters. You stay signed in here; other devices are signed out.</DialogDescription>
          </DialogHeader>
          <Field id="pw-current" label="Current password" value={current} onChange={setCurrent} autoComplete="current-password" />
          <Field id="pw-new" label="New password" value={next} onChange={setNext} autoComplete="new-password" />
          <Field id="pw-confirm" label="Repeat new password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
          {error && <p className="rounded-lg bg-crimson-soft px-3 py-2 text-sm text-crimson">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !current || !next}>
              {busy && <LoaderCircleIcon className="animate-spin" />}
              Change password
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Field({
  id,
  label,
  value,
  onChange,
  autoComplete,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
  autoComplete: string
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="password"
        required
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 rounded-lg"
      />
    </div>
  )
}
