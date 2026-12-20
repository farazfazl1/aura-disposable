"use client"

import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type SetStateAction } from "react"
import { initialAdminQuery, type AdminInitialQuery } from "@/lib/admin-session-query"
import type { OrderPage } from "@/lib/admin-orders"
import type { ProductRecord } from "@/lib/catalog-model"

const QUERY_MAX_AGE = 15_000
const READ_TIMEOUT = 18_000
const dataChangedEvent = "aura-admin-data-changed"

type CachedQuery = { data: unknown; fetchedAt: number }
type PendingQuery = { promise: Promise<unknown>; controller: AbortController }
type QueryCache = { entries: Map<string, CachedQuery>; pending: Map<string, PendingQuery>; generation: number }
const AdminQueryContext = createContext<QueryCache | null>(null)

export function AdminQueryProvider({ initialQuery, children }: { initialQuery?: AdminInitialQuery; children: ReactNode }) {
  const [cache] = useState<QueryCache>(() => {
    const initialCache: QueryCache = { entries: new Map(), pending: new Map(), generation: 0 }
    if (initialQuery) remember(initialCache, initialQuery.path, initialQuery.data)
    return initialCache
  })
  useEffect(() => {
    const invalidate = () => {
      cache.entries.clear()
      cache.generation++
      for (const request of cache.pending.values()) request.controller.abort()
      cache.pending.clear()
    }
    window.addEventListener(dataChangedEvent, invalidate)
    return () => {
      window.removeEventListener(dataChangedEvent, invalidate)
      invalidate()
    }
  }, [cache])
  return createElement(AdminQueryContext.Provider, { value: cache }, children)
}

function cachedQuery<T>(cache: QueryCache | null, path: string | null): T | null {
  if (!cache || !path) return null
  const fresh = (key: string) => {
    const entry = cache.entries.get(key)
    if (entry && Date.now() - entry.fetchedAt < QUERY_MAX_AGE) return entry.data
    return undefined
  }
  const existing = fresh(path)
  if (existing !== undefined) return existing as T
  // The product table already returns complete records, including revisions.
  // Reuse a freshly loaded row when opening its editor.
  const detail = path.match(/^\/products\/([0-9a-f-]{36})$/i)
  if (detail) {
    const products = fresh("/products") as ProductRecord[] | undefined
    return (products?.find((product) => product.id === detail[1]) as T | undefined) ?? null
  }
  return null
}

function remember(cache: QueryCache, path: string, data: unknown) {
  const now = Date.now()
  for (const [key, entry] of cache.entries) {
    if (now - entry.fetchedAt >= QUERY_MAX_AGE) cache.entries.delete(key)
  }
  cache.entries.set(path, { data, fetchedAt: now })
  if (path === "/overview") {
    const orderPage = (data as { initialOrders?: OrderPage } | null)?.initialOrders
    const ordersPath = initialAdminQuery("/admin-aura/orders", "")
    if (ordersPath && orderPage && Array.isArray(orderPage.orders)) {
      cache.entries.set(ordersPath, { data: orderPage, fetchedAt: now })
    }
  }
}

export function useAdminPrefetch() {
  const cache = useContext(AdminQueryContext)
  return useCallback((path: string | null) => {
    if (!cache || !path || cachedQuery(cache, path) !== null || cache.pending.has(path)) return
    const controller = new AbortController()
    const generation = cache.generation
    const promise = adminRequest(path, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted && cache.generation === generation) remember(cache, path, data)
      return data
    }).finally(() => {
      if (cache.pending.get(path)?.controller === controller) cache.pending.delete(path)
    })
    cache.pending.set(path, { promise, controller })
    // Prefetch failures are handled by the visible page's request or retry.
    void promise.catch(() => {})
  }, [cache])
}

export async function adminRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase()
  const sessionRequest = path.split("?")[0] === "/session"
  const controller = new AbortController()
  const abort = () => controller.abort(init?.signal?.reason)
  if (init?.signal?.aborted) abort()
  init?.signal?.addEventListener("abort", abort, { once: true })
  let timedOut = false
  const timer = method === "GET" || (sessionRequest && method === "POST") ? window.setTimeout(() => {
    timedOut = true
    controller.abort()
  }, READ_TIMEOUT) : undefined
  try {
    const response = await fetch(`/api/admin${path}`, {
      cache: "no-store",
      ...init,
      signal: controller.signal,
      headers: init?.body instanceof FormData ? init.headers : { "Content-Type": "application/json", ...init?.headers },
    })
    const result = await response.json().catch((error) => {
      if (controller.signal.aborted) throw error
      return null
    })
    if (!response.ok) {
      if (!sessionRequest && (response.status === 401 || (method === "GET" && response.status === 403))) {
        window.dispatchEvent(new Event("aura-admin-session-expired"))
      }
      throw new Error(result?.error ?? "The request failed. Please try again.")
    }
    if (result === null) throw new Error("The server returned an unexpected response. Please try again.")
    if (!sessionRequest && method !== "GET") window.dispatchEvent(new Event(dataChangedEvent))
    return result as T
  } catch (error) {
    if (timedOut) throw new Error("The server is taking longer than usual. Please try again.")
    throw error
  } finally {
    if (timer !== undefined) window.clearTimeout(timer)
    init?.signal?.removeEventListener("abort", abort)
  }
}

export function useAdminQuery<T>(path: string | null) {
  const cache = useContext(AdminQueryContext)
  const initialState = () => {
    const data = cachedQuery<T>(cache, path)
    return { path, data, error: "", loading: Boolean(path && data === null) }
  }
  const [state, setState] = useState(initialState)
  const [version, setVersion] = useState(0)
  const forceReload = useRef(false)
  const reload = useCallback(() => {
    forceReload.current = true
    setVersion((previous) => previous + 1)
  }, [])
  useEffect(() => {
    const force = forceReload.current
    forceReload.current = false
    if (!path) {
      setState({ path, data: null, error: "", loading: false })
      return
    }
    const existing = force ? null : cachedQuery<T>(cache, path)
    if (existing !== null) {
      setState({ path, data: existing, error: "", loading: false })
      return
    }
    const controller = new AbortController()
    const generation = cache?.generation
    setState((previous) => ({ path, data: previous.path === path ? previous.data : null, error: "", loading: true }))
    const pending = force ? undefined : cache?.pending.get(path)
    const request = pending ? pending.promise as Promise<T> : adminRequest<T>(path, { signal: controller.signal })
    request.then((result) => {
      if (controller.signal.aborted) return
      if (cache && cache.generation !== generation) {
        reload()
        return
      }
      if (cache) remember(cache, path, result)
      setState({ path, data: result, error: "", loading: false })
    }).catch((failure) => {
      if (controller.signal.aborted) return
      if (cache && cache.generation !== generation) {
        reload()
        return
      }
      setState((previous) => ({
        ...previous, error: failure instanceof Error ? failure.message : "Unable to load this page.", loading: false,
      }))
    }).finally(() => {
      if (!controller.signal.aborted) setState((previous) => ({ ...previous, loading: false }))
    })
    return () => controller.abort()
  }, [cache, path, version, reload])
  const setData = useCallback((next: SetStateAction<T | null>) => {
    setState((previous) => ({ ...previous, data: typeof next === "function" ? (next as (value: T | null) => T | null)(previous.data) : next }))
  }, [])
  const current = state.path === path ? state : initialState()
  return { data: current.data, setData, error: current.error, loading: current.loading, reload }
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
