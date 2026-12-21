"use client"

import * as React from "react"
import Link from "next/link"
import { EyeIcon, EyeOffIcon, LoaderCircleIcon } from "lucide-react"
import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { api } from "@/lib/api"
import { APP_FULL_NAME, APP_NAME } from "@/lib/brand"

/** Only same-site paths, so ?next= can't send someone to another website. */
function safeNext(): string {
  const next = new URLSearchParams(window.location.search).get("next")
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/app"
}

export default function LoginPage() {
  const [username, setUsername] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [showPassword, setShowPassword] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await api.login(username, password)
      // Full load so the app starts clean with the new session.
       
      window.location.assign(safeNext())
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-svh bg-background lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-navy-ink p-12 text-white lg:flex">
        <div className="absolute -top-40 -right-40 size-[520px] rounded-full bg-[radial-gradient(circle,rgba(233,162,28,0.22),transparent_65%)]" />
        <Link href="/" className="relative flex items-center gap-3">
          <Logo size={46} />
          <span className="flex flex-col">
            <span className="font-serif text-2xl leading-tight font-semibold tracking-[0.02em]">{APP_NAME}</span>
            <span className="text-xs text-white/65">{APP_FULL_NAME}</span>
          </span>
        </Link>
        <div className="relative max-w-md">
          <p className="font-serif text-[34px] leading-[1.15] font-medium">
            Every answer cites the page it came from.
          </p>
          <p className="mt-4 text-white/70">Orders, circulars and gazette notifications, searchable in English and Hindi.</p>
        </div>
        <p className="relative text-xs text-white/50">Unauthorised access is prohibited.</p>
      </aside>

      <main className="flex items-center justify-center px-6 py-12">
        <form onSubmit={submit} className="flex w-full max-w-[380px] flex-col gap-5">
          <Link href="/" className="flex items-center gap-2.5 lg:hidden">
            <Logo size={38} />
            <span className="font-serif text-xl font-semibold">{APP_NAME}</span>
          </Link>
          <div>
            <h1 className="font-serif text-[32px] leading-tight font-medium tracking-[-0.01em]">Sign in</h1>
            <p className="mt-1 text-sm text-muted-foreground">Use the account your administrator gave you.</p>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="h-11 rounded-xl bg-card"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 rounded-xl bg-card pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                title={showPassword ? "Hide password" : "Show password"}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-muted-foreground transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:outline-none"
              >
                {showPassword ? <EyeOffIcon className="size-[18px]" /> : <EyeIcon className="size-[18px]" />}
              </button>
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-xl bg-crimson-soft px-3.5 py-2.5 text-sm text-crimson">
              {error}
            </p>
          )}

          <Button type="submit" disabled={busy} className="h-11 rounded-xl text-[15px]">
            {busy && <LoaderCircleIcon className="animate-spin" />}
            Sign in
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            Forgot your password? Ask an administrator to reset it.
          </p>
        </form>
      </main>
    </div>
  )
}
