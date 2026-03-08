import { useRef, useState } from 'react'
import { streamChat, type ChatMessage, type Citation } from '../api/client'

export interface Session {
  id: string           // client-generated UUID, used as the key in localStorage
  bedrockSessionId?: string  // assigned by Bedrock on first message, reused for continuity
  name: string         // auto-set from first user message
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
    <div className="px-3 py-2.5 bg-gray-900/40">
      <p className="font-medium text-gray-300 mb-1 flex items-center gap-1.5">
        <svg className="w-3 h-3 text-orange-400 shrink-0" fill="currentColor" viewBox="0 0 20 20">
          <path fillRule="evenodd"
            d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z"
            clipRule="evenodd" />
        </svg>
        {citation.filename}
        {pageNumber != null && (
          <span className="ml-auto text-gray-500 font-normal">p. {pageNumber}</span>
        )}
      </p>
      <p className={`text-gray-500 leading-relaxed ${expanded ? '' : 'line-clamp-3'}`}>
        {citation.excerpt}
      </p>
      <button
        onClick={() => setExpanded(e => !e)}
        className="mt-1 text-orange-400 hover:text-orange-300 transition-colors"
      >
        {expanded ? 'See less' : 'See more'}
      </button>
    </div>
  )
}

function SourcesPanel({ citations }: { citations: Citation[] }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="mt-2 border border-gray-700 rounded-xl overflow-hidden text-xs">
      <button
        onClick={() => setExpanded(e => !e)}
        className="w-full flex items-center justify-between px-3 py-2 bg-gray-800/60 hover:bg-gray-700/60 transition-colors text-gray-400"
      >
        <span className="flex items-center gap-1.5">
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          {citations.length} source{citations.length !== 1 ? 's' : ''}
        </span>
        <svg
          className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
          fill="none" stroke="currentColor" viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {expanded && (
        <div className="divide-y divide-gray-700/50">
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

    // Optimistically append user + empty assistant message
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
      <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-4">
        {messages.length === 0 && (
          <p className="text-gray-500 text-sm text-center mt-8">
            Upload a document and ask a question.
          </p>
        )}
        {messages.map((msg, i) => (
          <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-prose w-full ${msg.role === 'user' ? 'flex justify-end' : ''}`}>
              <div
                className={`px-4 py-2 rounded-2xl text-sm whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-orange-600 text-white max-w-prose'
                    : 'bg-gray-800 text-gray-100 w-full'
                }`}
              >
                {msg.content}
                {streaming && i === messages.length - 1 && msg.role === 'assistant' && (
                  <span className="inline-block w-1.5 h-4 ml-0.5 bg-gray-400 animate-pulse align-middle" />
                )}
              </div>
              {msg.citations && msg.citations.length > 0 && (
                <SourcesPanel citations={msg.citations} />
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="p-4 border-t border-gray-800 flex gap-2">
        <input
          className="flex-1 bg-gray-800 rounded-lg px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-orange-500 placeholder-gray-500"
          placeholder="Ask a question about your documents..."
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
          disabled={streaming}
        />
        <button
          onClick={send}
          disabled={streaming || !input.trim()}
          className="px-4 py-2 text-sm rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          Send
        </button>
      </div>
    </>
  )
}
