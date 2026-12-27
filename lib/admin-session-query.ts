import { deliveryStatuses } from "@/lib/admin-orders"

export type AdminInitialQuery = { path: string; data: unknown }

export function initialAdminQuery(pathname: string, search: string): string | null {
  if (pathname === "/admin-aura") return "/overview"
  if (pathname === "/admin-aura/products") return "/products"
  if (pathname === "/admin-aura/media") return "/media"
  if (pathname === "/admin-aura/settings") return "/settings"
  if (pathname === "/admin-aura/orders") {
    const status = new URLSearchParams(search).get("status")
    const delivery = deliveryStatuses.find((value) => value === status) ?? "all"
    return "/orders?" + new URLSearchParams({ page: "1", status: delivery, payment: "all", search: "" })
  }
  const detail = pathname.match(/^\/admin-aura\/products\/([0-9a-f-]{36})$/i)
  return detail ? `/products/${detail[1]}` : null
}

export function adminSessionPath(pathname: string, search: string) {
  const initial = initialAdminQuery(pathname, search)
  return initial ? "/session?" + new URLSearchParams({ initial }) : "/session"
}
