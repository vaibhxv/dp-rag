"use client"

import * as React from "react"
import {
  BanIcon,
  CheckCircle2Icon,
  CopyIcon,
  KeyRoundIcon,
  LoaderCircleIcon,
  MoreHorizontalIcon,
  ShieldIcon,
  Trash2Icon,
  UserPlusIcon,
  UserRoundIcon,
} from "lucide-react"
import { toast } from "sonner"
import { initials, roleLabel } from "@/components/account-menu"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api, type Role, type UserDto } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import { cn } from "cn"

/** A readable one-time password for a new or reset account, e.g. "kite-river-4821-amber". */
function generatePassword() {
  const words = ["amber", "river", "kite", "maple", "cedar", "harbor", "lotus", "orbit", "falcon", "delta", "ember", "summit", "willow", "coral", "quartz", "meadow"]
  const r = new Uint32Array(4)
  crypto.getRandomValues(r)
  const w = (i: number) => words[r[i]! % words.length]
  return `${w(0)}-${w(1)}-${1000 + (r[2]! % 9000)}-${w(3)}`
}

type Dialogs =
  | { kind: "create" }
  | { kind: "reset"; user: UserDto }
  | { kind: "delete"; user: UserDto }
  | { kind: "credentials"; username: string; password: string; created: boolean }
  | null

export function UsersView() {
  const { user: me } = useAuth()
  const [users, setUsers] = React.useState<UserDto[] | null>(null)
  const [dialog, setDialog] = React.useState<Dialogs>(null)

  const load = React.useCallback(async () => {
    try {
      setUsers(await api.listUsers())
    } catch (e) {
      toast.error((e as Error).message)
    }
  }, [])
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on mount
    void load()
  }, [load])

  const patch = async (u: UserDto, change: Parameters<typeof api.updateUser>[1], done: string) => {
    try {
      await api.updateUser(u.id, change)
      toast.success(done)
      void load()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const admins = users?.filter((u) => u.role === "admin").length ?? 0

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="flex flex-col gap-6 px-6 py-8 max-sm:gap-5 max-sm:px-4 max-sm:py-6 sm:px-9">
        <header className="flex flex-wrap items-end gap-4">
          <div className="min-w-[260px] flex-1">
            <div className="text-xs font-semibold tracking-[0.1em] text-gold-ink uppercase">Users</div>
            <h1 className="mt-1 font-serif text-[40px] leading-[1.1] font-medium tracking-[-0.02em] max-sm:text-[30px]">
              {users ? `${users.length} account${users.length === 1 ? "" : "s"}` : "Accounts"}
            </h1>
            <p className="mt-1.5 max-w-[640px] text-ink-2/90">
              <strong className="font-semibold">Officers</strong> can ask questions and browse the library.{" "}
              <strong className="font-semibold">Admins</strong> can also add, archive and delete documents, and manage
              accounts.
            </p>
          </div>
          <Button className="h-11 rounded-xl px-4" onClick={() => setDialog({ kind: "create" })}>
            <UserPlusIcon />
            Add user
          </Button>
        </header>

        <div className="overflow-hidden rounded-[18px] border bg-card">
          {!users ? (
            <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
              <LoaderCircleIcon className="size-4 animate-spin" /> Loading accounts…
            </div>
          ) : (
            <ul className="divide-y">
              {users.map((u) => {
                const self = u.id === me.id
                return (
                  <li key={u.id} className={cn("flex items-center gap-3.5 px-5 py-3.5 max-sm:gap-3 max-sm:px-4", u.disabled && "opacity-60")}>
                    <span
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
                        u.role === "admin" ? "bg-navy-ink text-white" : "bg-accent text-accent-foreground"
                      )}
                    >
                      {initials(u.name) || "?"}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-semibold">{u.name}</span>
                        {self && <span className="text-xs text-muted-foreground">(you)</span>}
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                            u.role === "admin" ? "bg-gold-soft text-gold-ink" : "bg-muted text-ink-2"
                          )}
                        >
                          {roleLabel(u.role)}
                        </span>
                        {u.disabled && (
                          <span className="rounded-full bg-crimson-soft px-2 py-0.5 text-[11px] font-semibold text-crimson">
                            Disabled
                          </span>
                        )}
                      </span>
                      <span className="flex flex-wrap gap-x-1 text-xs text-muted-foreground">
                        <span className="truncate">{u.username}</span>
                        <span className="max-sm:hidden">·</span>
                        <span className="max-sm:w-full">
                          {u.lastLoginAt ? `last signed in ${new Date(u.lastLoginAt).toLocaleString()}` : "never signed in"}
                        </span>
                      </span>
                    </span>
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button variant="ghost" size="icon" aria-label={`Actions for ${u.username}`} className="rounded-[10px] text-muted-foreground" />
                        }
                      >
                        <MoreHorizontalIcon />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56">
                        <DropdownMenuItem onClick={() => setDialog({ kind: "reset", user: u })}>
                          <KeyRoundIcon />
                          Reset password
                        </DropdownMenuItem>
                        {!self && (
                          <>
                            <DropdownMenuItem
                              disabled={u.role === "admin" && admins <= 1}
                              onClick={() => {
                                const role: Role = u.role === "admin" ? "officer" : "admin"
                                void patch(u, { role }, `${u.name} is now ${role === "admin" ? "an admin" : "an officer"}`)
                              }}
                            >
                              {u.role === "admin" ? <UserRoundIcon /> : <ShieldIcon />}
                              {u.role === "admin" ? "Make officer" : "Make admin"}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                void patch(
                                  u,
                                  { disabled: !u.disabled },
                                  u.disabled ? `${u.name} can sign in again` : `${u.name} is disabled and signed out`
                                )
                              }
                            >
                              {u.disabled ? <CheckCircle2Icon /> : <BanIcon />}
                              {u.disabled ? "Enable account" : "Disable account"}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem variant="destructive" onClick={() => setDialog({ kind: "delete", user: u })}>
                              <Trash2Icon />
                              Delete account
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      <CreateUserDialog
        open={dialog?.kind === "create"}
        onClose={() => setDialog(null)}
        onCreated={(username, password) => {
          void load()
          setDialog({ kind: "credentials", username, password, created: true })
        }}
      />
      <ResetPasswordDialog
        user={dialog?.kind === "reset" ? dialog.user : null}
        onClose={() => setDialog(null)}
        onDone={(username, password) => setDialog({ kind: "credentials", username, password, created: false })}
      />
      <DeleteUserDialog
        user={dialog?.kind === "delete" ? dialog.user : null}
        onClose={() => setDialog(null)}
        onDeleted={() => {
          setDialog(null)
          void load()
        }}
      />
      <CredentialsDialog value={dialog?.kind === "credentials" ? dialog : null} onClose={() => setDialog(null)} />
    </div>
  )
}

function CreateUserDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: (username: string, password: string) => void
}) {
  const [name, setName] = React.useState("")
  const [username, setUsername] = React.useState("")
  const [role, setRole] = React.useState<Role>("officer")
  const [password, setPassword] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!open) return
    // Fresh form each time the dialog opens.
    /* eslint-disable react-hooks/set-state-in-effect */
    setName("")
    setUsername("")
    setRole("officer")
    setPassword(generatePassword())
    setError(null)
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [open])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const u = await api.createUser({ name, username, role, password })
      onCreated(u.username, password)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Add a user</DialogTitle>
            <DialogDescription>Share the username and password with them; they can change the password after signing in.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="nu-name">Full name</Label>
            <Input id="nu-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Insp. Ravi Kumar" className="h-10 rounded-lg" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="nu-username">Username</Label>
            <Input
              id="nu-username"
              required
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/\s+/g, "."))}
              placeholder="ravi.kumar"
              className="h-10 rounded-lg"
            />
            <span className="text-xs text-muted-foreground">3–64 characters: lowercase letters, digits, or . _ - @ + (an email address works).</span>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Role</Label>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Role">
              {(["officer", "admin"] as const).map((r) => (
                <button
                  type="button"
                  key={r}
                  role="radio"
                  aria-checked={role === r}
                  onClick={() => setRole(r)}
                  className={cn(
                    "flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2.5 text-left transition-colors",
                    role === r ? "border-primary bg-accent" : "bg-card hover:border-primary/40"
                  )}
                >
                  <span className="text-sm font-semibold">{roleLabel(r)}</span>
                  <span className="text-xs text-muted-foreground">
                    {r === "officer" ? "Ask and browse" : "Also manage documents and users"}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="nu-password">Temporary password</Label>
            <div className="flex gap-2">
              <Input id="nu-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-10 rounded-lg font-mono text-[13px]" />
              <Button type="button" variant="outline" className="h-10" onClick={() => setPassword(generatePassword())}>
                New
              </Button>
            </div>
          </div>
          {error && <p className="rounded-lg bg-crimson-soft px-3 py-2 text-sm text-crimson">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <LoaderCircleIcon className="animate-spin" />}
              Add user
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ResetPasswordDialog({
  user,
  onClose,
  onDone,
}: {
  user: UserDto | null
  onClose: () => void
  onDone: (username: string, password: string) => void
}) {
  const [password, setPassword] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  React.useEffect(() => {
    if (!user) return
    /* eslint-disable react-hooks/set-state-in-effect */
    setPassword(generatePassword())
    setError(null)
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [user])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return
    setBusy(true)
    setError(null)
    try {
      await api.updateUser(user.id, { password })
      onDone(user.username, password)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={Boolean(user)} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl">Reset password for {user?.name}</DialogTitle>
            <DialogDescription>They will be signed out everywhere and must use this password next time.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Input aria-label="New password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-10 rounded-lg font-mono text-[13px]" />
            <Button type="button" variant="outline" className="h-10" onClick={() => setPassword(generatePassword())}>
              New
            </Button>
          </div>
          {error && <p className="rounded-lg bg-crimson-soft px-3 py-2 text-sm text-crimson">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <LoaderCircleIcon className="animate-spin" />}
              Reset password
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function DeleteUserDialog({ user, onClose, onDeleted }: { user: UserDto | null; onClose: () => void; onDeleted: () => void }) {
  const [busy, setBusy] = React.useState(false)
  const remove = async () => {
    if (!user) return
    setBusy(true)
    try {
      await api.deleteUser(user.id)
      toast.success(`Deleted ${user.username}`)
      onDeleted()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open={Boolean(user)} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">Delete {user?.name}?</DialogTitle>
          <DialogDescription>
            The account <span className="font-medium text-foreground">{user?.username}</span> is removed and signed out.
            To block access but keep the account, disable it instead.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={remove} disabled={busy}>
            {busy && <LoaderCircleIcon className="animate-spin" />}
            Delete account
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Shown once after creating or resetting: the password isn't stored in readable form, so copy it now. */
function CredentialsDialog({
  value,
  onClose,
}: {
  value: { username: string; password: string; created: boolean } | null
  onClose: () => void
}) {
  const text = value ? `Username: ${value.username}\nPassword: ${value.password}\nSign in at: ${window.location.origin}/login` : ""
  return (
    <Dialog open={Boolean(value)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">{value?.created ? "User added" : "Password reset"}</DialogTitle>
          <DialogDescription>Send these to them now. The password can&apos;t be shown again.</DialogDescription>
        </DialogHeader>
        <pre className="rounded-xl border border-paper-line bg-paper px-4 py-3 font-mono text-[13px] leading-relaxed whitespace-pre-wrap">{text}</pre>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() =>
              navigator.clipboard
                .writeText(text)
                .then(() => toast.success("Copied"))
                .catch(() => toast.error("Couldn't copy: select the text instead"))
            }
          >
            <CopyIcon />
            Copy
          </Button>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
