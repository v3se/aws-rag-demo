const API_URL =
  window.__CONFIG__?.VITE_API_URL || import.meta.env.VITE_API_URL || '';

export interface Citation {
  filename: string;
  excerpt: string;
  s3_uri: string;
  metadata?: Record<string, unknown>;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
}

export type StreamEvent =
  | { type: 'text'; content: string }
  | { type: 'citations'; citations: Citation[] };

export type KbSyncStatus =
  | 'STARTING'
  | 'IN_PROGRESS'
  | 'COMPLETE'
  | 'FAILED'
  | 'STOPPING'
  | 'STOPPED'
  | 'NONE'
  | 'unknown';

export interface KbStatusResponse {
  status: KbSyncStatus;
  started_at?: string;
  updated_at?: string;
  message?: string;
}

export async function getKbStatus(): Promise<KbStatusResponse> {
  const res = await fetch(`${API_URL}/v1/kb/status`);
  if (!res.ok) throw new Error(`Failed to get KB status: ${res.statusText}`);
  return res.json();
}

export async function startKbSync(): Promise<void> {
  const res = await fetch(`${API_URL}/v1/kb/sync`, { method: 'POST' });
  if (!res.ok) throw new Error(`Failed to start KB sync: ${res.statusText}`);
}

export interface DocumentMetadata {
  id: string;
  filename: string;
  s3_key: string;
  created_at: string;
  size_bytes: number | null;
}

export interface UploadUrlResponse {
  upload_url: string;
  upload_fields: Record<string, string>;
  document_id: string;
}

export async function getUploadUrl(
  filename: string,
  contentType: string
): Promise<UploadUrlResponse> {
  const res = await fetch(`${API_URL}/v1/documents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filename, content_type: contentType }),
  });
  if (!res.ok) throw new Error(`Failed to get upload URL: ${res.statusText}`);
  return res.json();
}

export async function uploadFile(
  file: File,
  uploadUrl: string,
  fields: Record<string, string>
): Promise<void> {
  const form = new FormData();
  Object.entries(fields).forEach(([k, v]) => form.append(k, v));
  form.append('file', file);
  const res = await fetch(uploadUrl, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`Upload failed: ${res.statusText}`);
}

export async function listDocuments(): Promise<DocumentMetadata[]> {
  const res = await fetch(`${API_URL}/v1/documents`);
  if (!res.ok) throw new Error(`Failed to list documents: ${res.statusText}`);
  const data = await res.json();
  return data.documents;
}

export async function deleteDocument(s3Key: string): Promise<void> {
  const res = await fetch(
    `${API_URL}/v1/documents/${encodeURIComponent(s3Key)}`,
    {
      method: 'DELETE',
    }
  );
  if (!res.ok) throw new Error(`Failed to delete document: ${res.statusText}`);
}

// Streams a chat completion, yielding typed events: text chunks and citations.
// Conversation history is passed in `messages`; the backend folds the recent
// turns into the retrieval query instead of relying on Bedrock session IDs
// (which are incompatible with custom promptTemplates).
export async function* streamChat(
  messages: ChatMessage[]
): AsyncGenerator<StreamEvent> {
  const res = await fetch(`${API_URL}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'anthropic.claude-haiku-4-5-20251001-v1:0',
      messages,
      stream: true,
    }),
  });

  if (!res.ok) throw new Error(`Chat request failed: ${res.statusText}`);
  if (!res.body) throw new Error('No response body');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const data = line.slice(6);
      if (data === '[DONE]') return;
      try {
        const parsed = JSON.parse(data);
        if (parsed.type === 'citations') {
          yield { type: 'citations', citations: parsed.citations };
        } else {
          const content = parsed.choices?.[0]?.delta?.content;
          if (content) yield { type: 'text', content };
        }
      } catch {
        // ignore malformed chunks
      }
    }
  }
}
