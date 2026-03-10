import { type ReactNode, useEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter'
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism'
import { streamChat, type ChatMessage, type Citation } from '../api/client'

// Strip background colors from the theme's top-level code/pre rules to prevent
// the grey per-line highlight. Token-level styles (keywords, strings, etc.) are
// left intact so syntax colors still work if a theme uses token backgrounds.
const BG_STRIP_KEYS = ['pre[class*="language-"]', 'code[class*="language-"]']
const codeTheme = Object.fromEntries(
  Object.entries(oneDark).map(([key, value]) => {
    if (BG_STRIP_KEYS.includes(key) && typeof value === 'object' && value !== null) {
      const { background: _, backgroundColor: __, ...rest } = value as Record<string, unknown>
      return [key, rest]
    }
    return [key, value]
  }),
)

function CodeBlock({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false)

  // Extract text and language from the inner <code> element
  let text = ''
  let lang = ''
  if (children && typeof children === 'object' && 'props' in (children as React.ReactElement)) {
    const codeEl = children as React.ReactElement<{ className?: string; children?: ReactNode }>
    text = String(codeEl.props.children ?? '').replace(/\n$/, '')
    lang = (codeEl.props.className ?? '').replace('language-', '')
  } else {
    text = String(children ?? '').replace(/\n$/, '')
  }

  function copy() {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="relative group my-3 rounded-lg overflow-hidden border border-gray-600">
      <div className="flex items-center justify-between bg-gray-900 px-3 py-1.5">
        <span className="text-[11px] text-gray-500">{lang || 'text'}</span>
        <button
          onClick={copy}
          className="text-[11px] text-gray-500 hover:text-orange-400 transition-colors"
        >
          {copied ? 'copied!' : 'copy'}
        </button>
      </div>
      {lang ? (
        <SyntaxHighlighter
          language={lang}
          style={codeTheme}
          customStyle={{ margin: 0, borderRadius: 0, fontSize: '0.875rem', lineHeight: '1.4', background: '#111111' }}
          lineNumberStyle={{ minWidth: '2em', paddingRight: '1em', color: '#444' }}
          showLineNumbers
          wrapLines
          lineProps={{ style: { backgroundColor: 'transparent' } }}
        >
          {text}
        </SyntaxHighlighter>
      ) : (
        <pre className="bg-[#111111] overflow-x-auto text-sm leading-snug p-4">
          <code className="text-gray-300">{text}</code>
        </pre>
      )}
    </div>
  )
}

const markdownComponents = {
  // Override <pre> to render code blocks with copy button + syntax highlighting
  pre: ({ children }: { children?: ReactNode }) => <CodeBlock>{children}</CodeBlock>,
  // Override inline <code> only (not inside <pre>, which is handled above)
  code: ({ children }: { children?: ReactNode }) => (
    <code className="text-orange-400 bg-gray-800 px-1 py-0.5 rounded text-sm">{children}</code>
  ),
}

export interface Session {
  id: string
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

function ElapsedTimer() {
  const [elapsed, setElapsed] = useState(0)
  const startRef = useRef(Date.now())

  useEffect(() => {
    const interval = setInterval(() => {
      setElapsed(((Date.now() - startRef.current) / 1000))
    }, 100)
    return () => clearInterval(interval)
  }, [])

  return (
    <span className="text-xs text-gray-600 tabular-nums">{elapsed.toFixed(1)}s</span>
  )
}

function StreamingIndicator() {
  return (
    <div className="flex items-center gap-2 mt-2">
      <div className="flex gap-1">
        <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-[bounce_1s_ease-in-out_infinite_0ms]" />
        <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-[bounce_1s_ease-in-out_infinite_200ms]" />
        <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-[bounce_1s_ease-in-out_infinite_400ms]" />
      </div>
      <ElapsedTimer />
    </div>
  )
}

export function ChatWindow({ session, onSessionUpdate }: Props) {
  const [input, setInput] = useState('')
  const [streaming, setStreaming] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const messages = session.messages

  useEffect(() => {
    inputRef.current?.focus()
  }, [session.id])

  function scrollToBottom() {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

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

    // Scroll immediately after sending and refocus input
    setTimeout(() => {
      scrollToBottom()
      inputRef.current?.focus()
    }, 0)

    try {
      for await (const event of streamChat(history)) {
        if (event.type === 'text') {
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
        scrollToBottom()
      }
    } finally {
      setStreaming(false)
      inputRef.current?.focus()
    }
  }

  return (
    <>
      <div className="flex-1 overflow-y-auto px-3 py-4 md:px-6 md:py-6">
        <div className="mx-auto max-w-3xl flex flex-col gap-6">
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
                  {msg.content ? (
                    <div className="text-sm text-gray-300 leading-relaxed prose prose-invert prose-sm max-w-none prose-headings:text-gray-200 prose-strong:text-gray-200 prose-a:text-orange-400 prose-li:marker:text-gray-600 prose-pre:m-0 prose-pre:p-0 prose-pre:bg-transparent prose-pre:border-0">
                      <Markdown components={markdownComponents}>{msg.content}</Markdown>
                    </div>
                  ) : streaming && i === messages.length - 1 ? (
                    <StreamingIndicator />
                  ) : null}
                  {msg.citations && msg.citations.length > 0 && (
                    <SourcesPanel citations={msg.citations} />
                  )}
                </div>
              )}
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      </div>

      <div className="px-3 py-3 md:px-6 md:py-4 border-t border-gray-800 flex gap-3 max-w-3xl mx-auto w-full">
        <input
          ref={inputRef}
          className="flex-1 bg-transparent border-b border-gray-700 focus:border-orange-600 px-0 py-1.5 text-sm outline-none placeholder-gray-700 transition-colors"
          placeholder="ask something..."
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && !e.shiftKey && send()}
          disabled={streaming}
          autoFocus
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
