import { useEffect, useState, useSyncExternalStore } from 'react'
import { getAudit, listAudits, onStorageChange } from './storage'
import { getJob, onJobsChange, type Job } from './runner'
import { getApiKey, getModel, onSettingsChange } from './settings'
import type { Audit, AuditSummary } from './types'

export interface Route {
  path: string
  parts: string[]
  query: URLSearchParams
}

function parseHash(): Route {
  const raw = window.location.hash.replace(/^#/, '') || '/'
  const [path, qs] = raw.split('?')
  return { path, parts: path.split('/').filter(Boolean), query: new URLSearchParams(qs || '') }
}

export function useRoute(): Route {
  const [route, setRoute] = useState(parseHash)
  useEffect(() => {
    const on = () => {
      setRoute(parseHash())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

export function navigate(path: string) {
  window.location.hash = path
}

export function useAudit(id: string | undefined) {
  const [audit, setAudit] = useState<Audit | undefined | null>(null) // null = loading
  useEffect(() => {
    if (!id) return
    let alive = true
    const load = () =>
      getAudit(id).then((a) => {
        if (alive) setAudit(a)
      })
    load()
    const off = onStorageChange(load)
    return () => {
      alive = false
      off()
    }
  }, [id])
  return audit
}

export function useAuditList() {
  const [list, setList] = useState<AuditSummary[] | null>(null)
  useEffect(() => {
    let alive = true
    const load = () =>
      listAudits().then((l) => {
        if (alive) setList(l)
      })
    load()
    const off = onStorageChange(load)
    return () => {
      alive = false
      off()
    }
  }, [])
  return list
}

export function useJob(auditId: string | undefined): Job | undefined {
  const sub = (cb: () => void) => onJobsChange(cb)
  // snapshot must be stable between renders: use message+kind as identity
  const snap = () => {
    const j = auditId ? getJob(auditId) : undefined
    return j ? `${j.kind}|${j.message}` : ''
  }
  const key = useSyncExternalStore(sub, snap)
  return key && auditId ? getJob(auditId) : undefined
}

export function useSettings() {
  const sub = (cb: () => void) => onSettingsChange(cb)
  const key = useSyncExternalStore(sub, () => `${getApiKey() ? '1' : '0'}|${getModel()}`)
  const [hasKey, model] = key.split('|')
  return { hasKey: hasKey === '1', model }
}

export function useElapsed(since?: number) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!since) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [since])
  return since ? Math.max(0, Math.round((now - since) / 1000)) : 0
}
