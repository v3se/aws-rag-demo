import { useEffect, useState } from 'react'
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

  // Keep localStorage in sync whenever sessions change
  useEffect(() => {
    saveSessions(sessions)
  }, [sessions])

  const activeSession = sessions.find(s => s.id === activeId) ?? sessions[0]

  function createSession() {
    const s = newSession()
    setSessions(prev => [s, ...prev])
    setActiveId(s.id)
  }

  function selectSession(id: string) {
    setActiveId(id)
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
    <div className="flex flex-col h-screen bg-gray-950 text-gray-100">
      <header className="px-6 py-4 border-b border-gray-800 flex items-center justify-between">
        <h1 className="text-xl font-semibold">AWS RAG Demo</h1>
      </header>

      <main className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-72 border-r border-gray-800 flex flex-col overflow-hidden">
          {/* Sessions */}
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
                Sessions
              </span>
              <button
                onClick={createSession}
                className="text-xs text-orange-400 hover:text-orange-300 transition-colors"
                title="New session"
              >
                + New
              </button>
            </div>

            {sessions.map(s => (
              <div
                key={s.id}
                className={`group flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer transition-colors ${
                  s.id === activeId
                    ? 'bg-orange-600/30 text-gray-100'
                    : 'hover:bg-gray-800 text-gray-400'
                }`}
                onClick={() => selectSession(s.id)}
              >
                <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                    d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-4 4-1-4z" />
                </svg>
                <span className="flex-1 text-xs truncate">{s.name}</span>
                <button
                  onClick={e => { e.stopPropagation(); deleteSession(s.id) }}
                  className="opacity-0 group-hover:opacity-100 text-gray-600 hover:text-red-400 transition-all"
                  title="Delete session"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}
          </div>

          {/* Divider */}
          <div className="border-t border-gray-800 p-4 flex flex-col gap-4">
            <KbStatus syncTrigger={fileRefresh} />
            <DocumentUpload onUploadComplete={() => setFileRefresh(n => n + 1)} />
            <FileList
              refreshTrigger={fileRefresh}
              onDeleteComplete={() => setFileRefresh(n => n + 1)}
            />
          </div>
        </aside>

        {/* Chat area */}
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
