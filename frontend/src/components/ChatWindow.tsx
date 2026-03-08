import { useRef, useState } from 'react'
import { streamChat, type ChatMessage, type Citation } from '../api/client'

export interface Session {
  id: string
  bedrockSessionId?: string
  name: string
  createdAt: number
  messages: ChatMessage[]
}

interface Props {
  session: Session
  onSessionUpdate: (updated: Session) => void
}

const PAGE_NUMBER_KEYS = [
  'x-amz-bedrock-kb-document-page-number',
  'page_number',
  'page',
  'pageNumber',
]

function getPageNumber(metadata?: Record<string, unknown>): number | null {
  if (!metadata) return null
  for (const key of PAGE_NUMBER_KEYS) {
    const val = metadata[key]
    if (val != null) return Number(val)
  }
  return null
}

function CitationCard({ citation }: { citation: Citation }) {
  const [expanded, setExpanded] = useState(false)
  const pageNumber = getPageNumber(citation.metadata)

  return (
    <div className="py-2 border-t border-gray-800 first:border-t-0">
      <div className="flex items-baseline gap-2 mb-1">
        <span className="text-gray-300 text-xs">{citation.filename}</span>
        {pageNumber != null && (
          <span className="text-gray-600 text-xs">p. {pageNumber}</span>
        )}
      </div>
      <p className={`text-gray-500 text-xs leading-relaxed ${expanded ? '' : 'line-clamp-3'}`}>
        {citation.excerpt}
      </p>
      <button
        onClick={() => setExpanded(e => !e)}
        className="mt-1 text-xs text-gray-400 hover:text-orange-400 transition-colors"
      >
        {expanded ? 'less' : 'more'}
      </button>
    </div>
  )
}

function SourcesPanel({ citations }: { citations: Citation[] }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="mt-3 text-xs">
      <button
        onClick={() => setExpanded(e => !e)}
        className="flex items-center gap-1.5 text-gray-400 hover:text-orange-400 transition-colors"
      >
        <svg
          className={`w-3 h-3 transition-transform ${expanded ? 'rotate-90' : ''}`}
          fill="none" stroke="currentColor" viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
        </svg>
        {citations.length} source{citations.length !== 1 ? 's' : ''}
      </button>

      {expanded && (
        <div className="mt-2 pl-3 border-l border-gray-800">
          {citations.map((c, i) => (
            <CitationCard key={i} citation={c} />
          ))}
        </div>
      )}
    </div>
  )
}

export function ChatWindow({ session, onSessionUpdate }: Props) {
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const messages = session.messages

  async function send() {
    if (!input.trim() || streaming) return

    const userMessage: ChatMessage = { role: 'user', content: input.trim() }
    const history = [...messages, userMessage].map(({ role, content }) => ({ role, content }))

    let current: Session = {
      ...session,
      name: session.name === 'New Chat' ? input.trim().slice(0, 40) : session.name,
      messages: [...messages, userMessage, { role: 'assistant', content: '' }],
    }
    onSessionUpdate(current)
    setInput('')
    setStreaming(true)

    try {
      for await (const event of streamChat(history, session.bedrockSessionId)) {
        if (event.type === 'session_id') {
          current = { ...current, bedrockSessionId: event.session_id }
        } else if (event.type === 'text') {
          const msgs = [...current.messages]
          msgs[msgs.length - 1] = {
            ...msgs[msgs.length - 1],
            content: msgs[msgs.length - 1].content + event.content,
          }
          current = { ...current, messages: msgs }
        } else if (event.type === 'citations') {
          const msgs = [...current.messages]
          msgs[msgs.length - 1] = { ...msgs[msgs.length - 1], citations: event.citations }
          current = { ...current, messages: msgs }
        }
        onSessionUpdate(current)
        bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
      }
    } finally {
      setStreaming(false)
    }
  }

  return (
    <>
      <div className="flex-1 overflow-y-auto px-6 py-6 flex flex-col gap-6">
        {messages.length === 0 && (
          <p className="text-gray-600 text-sm mt-8">
            Upload a document and ask a question.
          </p>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
            <span className="text-xs text-gray-700 mb-1">
              {msg.role === 'user' ? 'you' : 'assistant'}
            </span>
            {msg.role === 'user' ? (
              <p className="text-sm text-gray-200 border-l-2 border-orange-600 pl-3 max-w-prose whitespace-pre-wrap">
                {msg.content}
              </p>
            ) : (
              <div className="w-full max-w-prose">
                <p className="text-sm text-gray-300 leading-relaxed whitespace-pre-wrap">
                  {msg.content}
                  {streaming && i === messages.length - 1 && (
                    <span className="inline-block w-1.5 h-3.5 ml-0.5 bg-gray-500 animate-pulse align-middle" />
                  )}
                </p>
                {msg.citations && msg.citations.length > 0 && (
                  <SourcesPanel citations={msg.citations} />
                )}
              </div>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="px-6 py-4 border-t border-gray-800 flex gap-3">
        <input
          className="flex-1 bg-transparent border-b border-gray-700 focus:border-orange-600 px-0 py-1.5 text-sm outline-none placeholder-gray-700 transition-colors"
          placeholder="ask something..."
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
          disabled={streaming}
        />
        <button
          onClick={send}
          disabled={streaming || !input.trim()}
          className="text-sm text-gray-500 hover:text-orange-400 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
        >
          send
        </button>
      </div>
    </>
  )
}
