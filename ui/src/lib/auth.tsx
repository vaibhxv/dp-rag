"use client"

import * as React from "react"
import { Logo } from "@/components/logo"
import { api, type UserDto } from "@/lib/api"

interface AuthState {
  user: UserDto
  isAdmin: boolean
  logout: () => Promise<void>
}

const AuthContext = React.createContext<AuthState | null>(null)

/**
 * Loads the signed-in user before rendering the app. A 401 from /auth/me
 * redirects to /login (see api.ts), so children always have a user.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = React.useState<UserDto | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    api
      .me()
      .then(setUser)
      .catch((e: Error) => setError(e.message))
  }, [])

  const value = React.useMemo<AuthState | null>(
    () =>
      user && {
        user,
        isAdmin: user.role === "admin",
        logout: async () => {
          await api.logout().catch(() => undefined)
          // Full reload on purpose: drops chats and documents held in memory.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign("/login")
        },
      },
    [user]
  )

  if (!value) {
    return (
      <div className="flex h-svh flex-col items-center justify-center gap-3 bg-background text-sm text-muted-foreground">
        <Logo size={44} className={error ? undefined : "animate-pulse"} />
        {error ? `Could not reach the server: ${error}` : "Signing you in…"}
      </div>
    )
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = React.useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider")
  return ctx
}
