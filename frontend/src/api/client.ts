const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

export interface Citation {
  filename: string
  excerpt: string
  s3_uri: string
}

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
  citations?: Citation[]
}

export type StreamEvent =
  | { type: 'text'; content: string }
  | { type: 'citations'; citations: Citation[] }

export interface UploadUrlResponse {
  upload_url: string
  upload_fields: Record<string, string>
  document_id: string
}

export async function getUploadUrl(filename: string, contentType: string): Promise<UploadUrlResponse> {
  const res = await fetch(`${API_URL}/v1/documents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename, content_type: contentType }),
  })
  if (!res.ok) throw new Error(`Failed to get upload URL: ${res.statusText}`)
  return res.json()
}

export async function uploadFile(file: File, uploadUrl: string, fields: Record<string, string>): Promise<void> {
  const form = new FormData()
  Object.entries(fields).forEach(([k, v]) => form.append(k, v))
  form.append('file', file)
  const res = await fetch(uploadUrl, { method: 'POST', body: form })
  if (!res.ok) throw new Error(`Upload failed: ${res.statusText}`)
}

// Calls the chat endpoint with stream=true and yields typed events (text chunks + final citations)
export async function* streamChat(messages: ChatMessage[]): AsyncGenerator<StreamEvent> {
  const res = await fetch(`${API_URL}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'anthropic.claude-haiku-4-5-20251001-v1:0',
      messages,
      stream: true,
    }),
  })

  if (!res.ok) throw new Error(`Chat request failed: ${res.statusText}`)
  if (!res.body) throw new Error('No response body')

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue
      const data = line.slice(6)
      if (data === '[DONE]') return
      try {
        const parsed = JSON.parse(data)
        if (parsed.type === 'citations') {
          yield { type: 'citations', citations: parsed.citations }
        } else {
          const content = parsed.choices?.[0]?.delta?.content
          if (content) yield { type: 'text', content }
        }
      } catch {
        // ignore malformed chunks
      }
    }
  }
}
