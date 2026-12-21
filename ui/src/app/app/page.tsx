import type { Metadata } from "next"
import { AppShell } from "@/components/app-shell"
import { AuthProvider } from "@/lib/auth"

export const metadata: Metadata = { robots: { index: false } }

export default function AppPage() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  )
}
