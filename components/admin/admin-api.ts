"use client"

import { useCallback, useEffect, useState } from "react"

export async function adminRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/admin${path}`, {
    cache: "no-store",
    ...init,
    headers: init?.body instanceof FormData ? init.headers : { "Content-Type": "application/json", ...init?.headers },
  })
  const result = await response.json().catch(() => null)
  if (!response.ok) {
    if (response.status === 401 && path !== "/session") window.dispatchEvent(new Event("aura-admin-session-expired"))
    throw new Error(result?.error ?? "The request failed. Please try again.")
  }
  return result as T
}

export function useAdminQuery<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [version, setVersion] = useState(0)
  const reload = useCallback(() => setVersion((previous) => previous + 1), [])
  useEffect(() => {
    if (!path) {
      setLoading(false)
      return
    }
    const controller = new AbortController()
    setLoading(true)
    setError("")
    adminRequest<T>(path, { signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) setData(result)
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Unable to load this page.")
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [path, version])
  return { data, setData, error, loading, reload }
}

export function useVisibleRefresh(reload: () => void) {
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") reload()
    }
    const interval = window.setInterval(refresh, 30_000)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [reload])
}
