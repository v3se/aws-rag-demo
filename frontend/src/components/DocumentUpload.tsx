import { useRef, useState } from 'react'
import { getUploadUrl, uploadFile, startKbSync } from '../api/client'

interface Props {
  onUploadComplete: () => void
}

export function DocumentUpload({ onUploadComplete }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<'idle' | 'uploading' | 'error'>('idle')
  const [error, setError] = useState<string | null>(null)

  async function handleFile(file: File) {
    setStatus('uploading')
    setError(null)
    try {
      const { upload_url, upload_fields } = await getUploadUrl(file.name, file.type)
      await uploadFile(file, upload_url, upload_fields)
      startKbSync().catch(() => {})
      setStatus('idle')
      onUploadComplete()
    } catch (e) {
      setStatus('error')
      setError(e instanceof Error ? e.message : 'Upload failed')
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        onClick={() => inputRef.current?.click()}
        disabled={status === 'uploading'}
        className="w-full px-3 py-1.5 text-sm border border-gray-700 text-gray-400 hover:border-orange-600 hover:text-orange-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
      >
        {status === 'uploading' ? 'uploading...' : '+ upload document'}
      </button>

      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.pptx,.txt"
        className="hidden"
        onChange={e => {
          const file = e.target.files?.[0]
          if (file) handleFile(file)
          e.target.value = ''
        }}
      />

      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  )
}
