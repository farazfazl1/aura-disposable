import type { Metadata } from "next"
import type { ReactNode } from "react"
import AdminShell from "@/components/admin/AdminShell"

export const metadata: Metadata = {
  title: "Aura Admin",
  robots: { index: false, follow: false },
  icons: { icon: "/aura-admin-icon.svg" },
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>
}
