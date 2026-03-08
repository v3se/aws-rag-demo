import { useEffect, useRef, useState } from 'react'
import { getKbStatus, type KbStatusResponse } from '../api/client'

const ACTIVE_STATUSES = new Set(['STARTING', 'IN_PROGRESS', 'STOPPING'])
const TERMINAL_STATUSES = new Set(['COMPLETE', 'FAILED', 'STOPPED'])
const POLL_ACTIVE_MS = 3000
// S3 event → Lambda → Bedrock takes a few seconds; delay the first poll after
// a user action so we don't read the previous job's stale COMPLETE status.
const TRIGGER_DELAY_MS = 3000

interface Props {
  syncTrigger: number  // increment to signal upload/delete completed
}

export function KbStatus({ syncTrigger }: Props) {
  const [status, setStatus] = useState<KbStatusResponse | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  const isInitialMount = useRef(true)

  useEffect(() => {
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>

    const isFirst = isInitialMount.current
    isInitialMount.current = false

    // On upload/delete: immediately show spinner while we wait for the
    // ingestion job to appear in Bedrock before polling.
    if (!isFirst) setPending(true)

    async function poll() {
      try {
        const s = await getKbStatus()
        if (cancelled) return
        setPending(false)
        setStatus(s)
        setError(false)
        // Stop polling once the job reaches a terminal state — no point in
        // continuing to hit the API when nothing is changing.
        if (!TERMINAL_STATUSES.has(s.status)) {
          timer = setTimeout(poll, POLL_ACTIVE_MS)
        }
      } catch {
        if (!cancelled) {
          setPending(false)
          setError(true)
        }
      }
    }

    timer = setTimeout(poll, isFirst ? 0 : TRIGGER_DELAY_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [syncTrigger])

  if (!status && !pending && !error) return null

  const isActive = pending || (status ? ACTIVE_STATUSES.has(status.status) : false)

  const label = pending
    ? 'Syncing KB...'
    : error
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

  const tooltip = status?.message ? `${label}: ${status.message}` : label

  return (
    <div className="flex items-center gap-2 px-1 py-1 text-xs text-gray-500" title={tooltip}>
      {isActive ? (
        <svg className="w-3 h-3 shrink-0 animate-spin text-orange-400" fill="none" viewBox="0 0 24 24">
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
