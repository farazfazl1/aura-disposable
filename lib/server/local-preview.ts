import { headers } from "next/headers"

export function isLocalPreview(host = headers().get("host")) {
  return process.env.NODE_ENV === "development" &&
    process.env.AURA_ADMIN_LOCAL_PREVIEW === "1" &&
    /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/i.test(host ?? "")
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin")
  const host = request.headers.get("host")
  try {
    return origin !== null && new URL(origin).host.toLowerCase() === host?.toLowerCase()
      && (isLocalPreview(host) || new URL(origin).protocol === "https:" || process.env.NODE_ENV === "development")
  } catch {
    return false
  }
}
