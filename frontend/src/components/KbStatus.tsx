import { useEffect, useState } from 'react'
import { getKbStatus, type KbStatusResponse } from '../api/client'

const ACTIVE_STATUSES = new Set(['STARTING', 'IN_PROGRESS', 'STOPPING'])
const POLL_ACTIVE_MS = 3000
const POLL_IDLE_MS = 10000

interface Props {
  syncTrigger: number  // increment to force an immediate poll (e.g. after upload/delete)
}

export function KbStatus({ syncTrigger }: Props) {
  const [status, setStatus] = useState<KbStatusResponse | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>

    async function poll() {
      try {
        const s = await getKbStatus()
        if (cancelled) return
        setStatus(s)
        setError(false)
        const delay = ACTIVE_STATUSES.has(s.status) ? POLL_ACTIVE_MS : POLL_IDLE_MS
        timer = setTimeout(poll, delay)
      } catch {
        if (!cancelled) {
          setError(true)
          timer = setTimeout(poll, POLL_IDLE_MS)
        }
      }
    }

    poll()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [syncTrigger])

  if (!status && !error) return null

  const isActive = status ? ACTIVE_STATUSES.has(status.status) : false

  const label = error
    ? 'Status unavailable'
    : status?.status === 'COMPLETE'
      ? 'KB in sync'
      : status?.status === 'FAILED'
        ? 'Sync failed'
        : status?.status === 'NONE'
          ? 'Not yet synced'
          : isActive
            ? 'Syncing KB...'
            : status?.status ?? 'Unknown'

  return (
    <div className="flex items-center gap-2 px-1 py-1 text-xs text-gray-500" title={label}>
      {isActive ? (
        <svg className="w-3 h-3 shrink-0 animate-spin text-indigo-400" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
        </svg>
      ) : status?.status === 'COMPLETE' ? (
        <span className="w-2 h-2 rounded-full bg-green-500 shrink-0" />
      ) : status?.status === 'FAILED' || error ? (
        <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
      ) : (
        <span className="w-2 h-2 rounded-full bg-gray-600 shrink-0" />
      )}
      <span>{label}</span>
    </div>
  )
}
