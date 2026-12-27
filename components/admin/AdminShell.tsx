"use client"

import { useEffect, useState, type FormEvent, type ReactNode } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ArrowUpRight, Boxes, ChevronRight, Images, LayoutGrid, LogOut, Settings, ShoppingBag, UserRound, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SidebarProvider, Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, SidebarGroup, SidebarGroupContent, SidebarInset, SidebarTrigger, useSidebar } from "@/components/ui/sidebar"
import { adminRequest, AdminQueryProvider, useAdminPrefetch } from "@/components/admin/admin-api"
import { ErrorState, LoadingState } from "@/components/admin/admin-ui"
import type { AdminIdentity, AdminSession } from "@/lib/server/admin-auth"
import { adminSessionPath, initialAdminQuery } from "@/lib/admin-session-query"

const navigation = [
  { title: "Overview", path: "/admin-aura", icon: LayoutGrid },
  { title: "Orders", path: "/admin-aura/orders", icon: ShoppingBag },
  { title: "Products", path: "/admin-aura/products", icon: Boxes },
  { title: "Media", path: "/admin-aura/media", icon: Images },
  { title: "Settings", path: "/admin-aura/settings", icon: Settings },
]

function activeNavigation(pathname: string) {
  return navigation.find((item) => item.path === "/admin-aura"
    ? pathname === item.path : pathname.startsWith(item.path)) ?? navigation[0]
}

function AdminNavigation({ identity, onLogout }: { identity: AdminIdentity; onLogout: () => void }) {
  const pathname = usePathname()
  const { setOpenMobile } = useSidebar()
  const selected = activeNavigation(pathname)
  const prefetch = useAdminPrefetch()
  const router = useRouter()
  const prepareNavigation = (path: string) => {
    if (path === selected.path) return
    router.prefetch(path)
    prefetch(initialAdminQuery(path, ""))
  }
  return <Sidebar collapsible="icon" className="border-sidebar-border">
    <SidebarHeader className="flex-row items-center justify-between gap-1 px-3 pt-7 pb-5 group-data-[collapsible=icon]:px-2">
      <Link href="/admin-aura" prefetch={false} className="flex items-center gap-2.5 px-2 group-data-[collapsible=icon]:px-0" onClick={() => setOpenMobile(false)}>
        <div className="grid size-8 shrink-0 place-items-center rounded-lg border border-[#74978a]/60 bg-[#23483a] text-xl font-black text-[#d5eba9]">A</div>
        <div className="overflow-hidden group-data-[collapsible=icon]:hidden">
          <div className="text-[23px] font-black leading-none tracking-[-0.035em]" style={{ fontFamily: '"Archivo Black", Inter, sans-serif' }}>AURA</div>
          <div className="mt-1 text-[10px] font-medium tracking-wide text-[#bacdc2]">Store management</div>
        </div>
      </Link>
      <Button type="button" variant="ghost" size="icon" aria-label="Close navigation" onClick={() => setOpenMobile(false)} className="size-11 shrink-0 text-[#ddebe2] hover:bg-[#27483c] hover:text-white lg:hidden"><X /></Button>
    </SidebarHeader>
    <SidebarContent className="px-2.5 group-data-[collapsible=icon]:px-2">
      <SidebarGroup className="p-0">
        <SidebarGroupContent>
          <SidebarMenu className="gap-1.5">
            {navigation.map((item) => <SidebarMenuItem key={item.path}>
              <SidebarMenuButton
                asChild isActive={selected.path === item.path} tooltip={item.title}
                className="h-11 gap-3 rounded-lg px-3 text-[13px] text-[#ddebe2] data-[active=true]:bg-[#d5eba9] data-[active=true]:font-semibold data-[active=true]:text-[#17362d] hover:bg-[#27483c] hover:text-white group-data-[collapsible=icon]:!size-8"
              >
                <Link href={item.path} prefetch={item.path === "/admin-aura/orders"}
                  onPointerEnter={() => prepareNavigation(item.path)}
                  onFocus={() => prepareNavigation(item.path)}
                  onClick={() => setOpenMobile(false)}><item.icon className="size-[18px]" /><span>{item.title}</span></Link>
              </SidebarMenuButton>
            </SidebarMenuItem>)}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </SidebarContent>
    <SidebarFooter className="gap-3 px-3 pb-5 group-data-[collapsible=icon]:px-2">
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton asChild tooltip="View storefront" className="h-11 text-[#d1e4d8] lg:h-10">
            <Link href="/store" target="_blank" prefetch={false}><ArrowUpRight /><span>View storefront</span></Link>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
      <div className="border-t border-sidebar-border pt-3">
        <div className="flex items-center gap-2.5 group-data-[collapsible=icon]:justify-center">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#416456] text-white"><UserRound className="size-4" /></span>
          <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
            <p className="truncate text-xs font-semibold">{identity.local ? "Local administrator" : "Administrator"}</p>
            <p className="truncate text-[11px] text-[#b8cec1]">{identity.local ? "Preview workspace" : identity.email}</p>
          </div>
          {!identity.local && <Button variant="ghost" size="icon" onClick={onLogout} aria-label="Sign out" className="size-11 text-white lg:size-8"><LogOut className="size-4" /></Button>}
        </div>
      </div>
    </SidebarFooter>
  </Sidebar>
}

function MobileNavigation() {
  const pathname = usePathname()
  const selected = activeNavigation(pathname)
  return <nav aria-label="Mobile admin navigation" className="aura-admin-mobile-nav fixed inset-x-0 bottom-0 z-30 border-t border-[#dce5dc] bg-[#fffefa] lg:hidden">
    <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center gap-1 px-2">
      {navigation.map((item) => {
        const active = item.path === selected.path
        return <Link key={item.path} href={item.path} prefetch={item.path === "/admin-aura/orders"}
          aria-current={active ? "page" : undefined}
          className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-lg text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${active ? "bg-[#e6efdf] font-semibold text-[#17362d]" : "text-[#586b60] hover:bg-[#f0f4ec]"}`}>
          <item.icon className="size-[21px]" aria-hidden="true" />{item.title}
        </Link>
      })}
    </div>
  </nav>
}

function Login({ onLogin, message }: { onLogin: (identity: AdminSession) => void; message: string }) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState(message)
  const [busy, setBusy] = useState(false)
  const login = async (event: FormEvent) => {
    event.preventDefault()
    setError("")
    setBusy(true)
    try { onLogin(await adminRequest<AdminSession>(adminSessionPath(window.location.pathname, window.location.search), { method: "POST", body: JSON.stringify({ email, password }) })) }
    catch (failure) { setError((failure as Error).message) }
    finally { setBusy(false); setPassword("") }
  }
  return <main className="aura-admin grid min-h-svh place-items-center bg-[#edf1ea] p-4 sm:p-5">
    <Card className="w-full max-w-[410px] rounded-2xl border-[#d6dfd6] shadow-lg">
      <CardHeader className="space-y-3 pb-5">
        <span className="text-xl font-black tracking-tighter text-[#17362d]">AURA</span>
        <CardTitle>Admin sign in</CardTitle>
        <p className="text-sm text-muted-foreground">Manage your catalog and orders.</p>
      </CardHeader>
      <CardContent>
        <form onSubmit={login} className="space-y-5">
          <div className="space-y-2"><Label htmlFor="admin-email">Email</Label><Input id="admin-email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="space-y-2"><Label htmlFor="admin-password">Password</Label><Input id="admin-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          {error && <ErrorState error={error} />}
          <Button className="h-11 w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
          <Button variant="outline" asChild className="h-11 w-full"><Link href="/" prefetch={false}>Back to storefront</Link></Button>
        </form>
      </CardContent>
    </Card>
  </main>
}

export default function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const [identity, setIdentity] = useState<AdminSession | null>(null)
  const [checking, setChecking] = useState(true)
  const [message, setMessage] = useState("")
  const [logoutError, setLogoutError] = useState("")
  useEffect(() => {
    let active = true
    const controller = new AbortController()
    adminRequest<AdminSession>(adminSessionPath(window.location.pathname, window.location.search), { signal: controller.signal }).then((value) => { if (active) setIdentity(value) })
      .catch((failure) => { if (active && failure.message !== "Sign in to continue.") setMessage(failure.message) })
      .finally(() => { if (active) setChecking(false) })
    const expired = () => { setMessage("Your session expired. Sign in again."); setIdentity(null) }
    window.addEventListener("aura-admin-session-expired", expired)
    return () => { active = false; controller.abort(); window.removeEventListener("aura-admin-session-expired", expired) }
  }, [])
  if (checking) return <div className="grid min-h-screen place-items-center"><LoadingState label="Opening Aura admin…" /></div>
  if (!identity) return <Login onLogin={setIdentity} message={message} />
  const current = activeNavigation(pathname)
  return <div className="aura-admin min-h-screen bg-[#f7f8f4]">
    <AdminQueryProvider initialQuery={identity.initialQuery}>
    <SidebarProvider className="min-h-screen" style={{ "--sidebar-width": "15rem", "--sidebar-width-icon": "3.25rem" } as React.CSSProperties}>
      <AdminNavigation identity={identity} onLogout={async () => {
        try { await adminRequest("/session", { method: "DELETE" }); setIdentity(null); setMessage("") }
        catch (failure) { setLogoutError((failure as Error).message) }
      }} />
      <SidebarInset className="min-w-0 bg-[#f7f8f4]">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-[#fffefa]/95 px-3 backdrop-blur sm:px-5 lg:h-16 lg:px-8">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <SidebarTrigger aria-label="Toggle navigation" className="size-11 lg:size-9" />
            <span className="h-5 w-px bg-border" />
            <Link href="/admin-aura" prefetch={false} className="inline-flex min-h-11 items-center text-xs font-semibold text-[#547065] sm:text-sm lg:min-h-0">AURA</Link>
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" />
            <Link href={current.path} prefetch={false} className="flex min-h-11 min-w-0 items-center font-medium lg:min-h-0"><span className="truncate">{current.title}</span></Link>
          </div>
          {identity.local && <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d5decf] bg-[#edf3e6] px-2.5 py-1 text-[11px] font-medium text-[#426139]"><span className="size-1.5 rounded-full bg-[#668746]" />Local preview</span>}
        </header>
        <div className="aura-admin-content mx-auto w-full max-w-[1450px] px-3 pt-5 sm:px-6 lg:px-8 lg:py-8">
          {logoutError && <ErrorState error={logoutError} />}
          {children}
        </div>
        <MobileNavigation />
      </SidebarInset>
    </SidebarProvider>
    </AdminQueryProvider>
  </div>
}
