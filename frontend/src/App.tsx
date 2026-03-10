import { useCallback, useEffect, useRef, useState } from 'react'
import { ChatWindow, type Session } from './components/ChatWindow'
import { DocumentUpload } from './components/DocumentUpload'
import { FileList } from './components/FileList'
import { KbStatus } from './components/KbStatus'

const STORAGE_KEY = 'rag-sessions'

function newSession(): Session {
  return {
    id: crypto.randomUUID(),
    name: 'New Chat',
    createdAt: Date.now(),
    messages: [],
  }
}

function loadSessions(): Session[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

function saveSessions(sessions: Session[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions))
}

export default function App() {
  const [sessions, setSessions] = useState<Session[]>(() => {
    const saved = loadSessions()
    return saved.length > 0 ? saved : [newSession()]
  })
  const [activeId, setActiveId] = useState<string>(() => sessions[0].id)
  const [fileRefresh, setFileRefresh] = useState(0)

  useEffect(() => {
    saveSessions(sessions)
  }, [sessions])

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const editRef = useRef<HTMLInputElement>(null)

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarWidth, setSidebarWidth] = useState(256)
  const dragging = useRef(false)

  const onMouseMove = useCallback((e: MouseEvent) => {
    if (!dragging.current) return
    const clamped = Math.min(Math.max(e.clientX, 160), 480)
    setSidebarWidth(clamped)
  }, [])

  const onMouseUp = useCallback(() => {
    dragging.current = false
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
  }, [])

  useEffect(() => {
    document.addEventListener('mousemove', onMouseMove)
    document.addEventListener('mouseup', onMouseUp)
    return () => {
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
    }
  }, [onMouseMove, onMouseUp])

  function startDrag() {
    dragging.current = true
    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'
  }

  const activeSession = sessions.find(s => s.id === activeId) ?? sessions[0]

  function startRename(s: Session) {
    setEditingId(s.id)
    setEditName(s.name)
    setTimeout(() => editRef.current?.select(), 0)
  }

  function commitRename() {
    if (editingId && editName.trim()) {
      setSessions(prev => prev.map(s => s.id === editingId ? { ...s, name: editName.trim() } : s))
    }
    setEditingId(null)
  }

  function createSession() {
    const s = newSession()
    setSessions(prev => [s, ...prev])
    setActiveId(s.id)
  }

  function selectSession(id: string) {
    setActiveId(id)
    setSidebarOpen(false)
  }

  function updateSession(updated: Session) {
    setSessions(prev => prev.map(s => s.id === updated.id ? updated : s))
  }

  function deleteSession(id: string) {
    setSessions(prev => {
      const next = prev.filter(s => s.id !== id)
      if (next.length === 0) {
        const fresh = newSession()
        setActiveId(fresh.id)
        return [fresh]
      }
      if (id === activeId) setActiveId(next[0].id)
      return next
    })
  }

  return (
    <div className="flex flex-col h-dvh bg-gray-950 text-gray-100">
      <header className="px-5 py-3 border-b border-gray-800 flex items-center gap-3">
        <button
          onClick={() => setSidebarOpen(o => !o)}
          className="md:hidden text-gray-400 hover:text-orange-400 transition-colors"
          aria-label="Toggle sidebar"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
        <span className="text-orange-500 font-bold tracking-tight">RAG</span>
        <span className="text-gray-600">/</span>
        <span className="text-gray-400 text-sm">demo</span>
      </header>

      <main className="flex flex-1 overflow-hidden relative">
        {/* Backdrop overlay for mobile */}
        {sidebarOpen && (
          <div
            className="md:hidden fixed inset-0 bg-black/50 z-20"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <aside
          className={`border-r border-gray-800 flex flex-col overflow-hidden shrink-0 bg-gray-950 transition-transform duration-200 ease-in-out
            fixed md:relative inset-y-0 left-0 z-30 md:z-auto md:translate-x-0
            ${sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}
          style={{ width: sidebarWidth, top: 'var(--header-h, 49px)' }}
        >
          {/* Sessions */}
          <div className="flex-1 overflow-y-auto">
            <div className="flex items-center justify-between px-4 pt-4 pb-2">
              <span className="text-xs text-gray-600">chats</span>
              <button
                onClick={createSession}
                className="text-xs text-gray-500 hover:text-orange-400 transition-colors"
                title="New session"
              >
                + new
              </button>
            </div>

            {sessions.map(s => (
              <div
                key={s.id}
                className={`group flex items-center gap-2 px-4 py-2 cursor-pointer border-l-2 transition-colors ${
                  s.id === activeId
                    ? 'border-orange-500 text-gray-100'
                    : 'border-transparent text-gray-500 hover:text-gray-300 hover:border-gray-700'
                }`}
                onClick={() => selectSession(s.id)}
              >
                {editingId === s.id ? (
                  <input
                    ref={editRef}
                    className="flex-1 text-sm bg-gray-800 border border-gray-700 rounded px-1 py-0.5 outline-none focus:border-orange-500 min-w-0"
                    value={editName}
                    onChange={e => setEditName(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={e => {
                      if (e.key === 'Enter') commitRename()
                      if (e.key === 'Escape') setEditingId(null)
                    }}
                  />
                ) : (
                  <span
                    className="flex-1 text-sm truncate"
                    onDoubleClick={e => { e.stopPropagation(); startRename(s) }}
                    title="Double-click to rename"
                  >
                    {s.name}
                  </span>
                )}
                <button
                  onClick={e => { e.stopPropagation(); deleteSession(s.id) }}
                  className="opacity-0 group-hover:opacity-100 text-gray-700 hover:text-red-400 transition-all"
                  title="Delete session"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}
          </div>

          {/* Bottom panel */}
          <div className="border-t border-gray-800 p-4 flex flex-col gap-3">
            <KbStatus syncTrigger={fileRefresh} />
            <DocumentUpload onUploadComplete={() => setFileRefresh(n => n + 1)} />
            <FileList
              refreshTrigger={fileRefresh}
              onDeleteComplete={() => setFileRefresh(n => n + 1)}
            />
          </div>
        </aside>

        <div
          onMouseDown={startDrag}
          className="hidden md:block w-1 cursor-col-resize hover:bg-orange-600 active:bg-orange-600 transition-colors shrink-0"
        />

        <section className="flex-1 flex flex-col overflow-hidden">
          <ChatWindow
            key={activeSession.id}
            session={activeSession}
            onSessionUpdate={updateSession}
          />
        </section>
      </main>
    </div>
  )
}
