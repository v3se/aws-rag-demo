import { useEffect, useState } from 'react'
import { listDocuments, deleteDocument, type DocumentMetadata } from '../api/client'

interface Props {
  refreshTrigger: number
  onDeleteComplete?: () => void
}

export function FileList({ refreshTrigger, onDeleteComplete }: Props) {
  const [files, setFiles] = useState<DocumentMetadata[]>([])
  const [confirmKey, setConfirmKey] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [expandedFile, setExpandedFile] = useState<string | null>(null)

  useEffect(() => {
    listDocuments()
      .then(setFiles)
      .catch(e => setError(e instanceof Error ? e.message : 'Failed to load files'))
  }, [refreshTrigger])

  async function handleDelete(file: DocumentMetadata) {
    setConfirmKey(null)
    setDeleting(file.s3_key)
    setError(null)
    try {
      await deleteDocument(file.s3_key)
      setFiles(prev => prev.filter(f => f.s3_key !== file.s3_key))
      onDeleteComplete?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed')
    } finally {
      setDeleting(null)
    }
  }

  if (files.length === 0 && !error) return null

  return (
    <div className="flex flex-col">
      <span className="text-xs text-gray-600 mb-1">files</span>
      {error && <p className="text-sm text-red-400 mb-1">{error}</p>}
      {files.map(file => (
        <div
          key={file.s3_key}
          className="group flex items-center gap-2 py-1.5 border-t border-gray-800 first:border-t-0"
        >
          <span
            className={`flex-1 text-sm text-gray-400 cursor-pointer hover:text-gray-300 transition-colors ${expandedFile === file.s3_key ? 'break-all' : 'truncate'}`}
            onClick={() => setExpandedFile(prev => prev === file.s3_key ? null : file.s3_key)}
            title={expandedFile === file.s3_key ? undefined : file.filename}
          >
            {file.filename}
          </span>

          {deleting === file.s3_key ? (
            <svg className="w-3.5 h-3.5 text-gray-600 animate-spin shrink-0" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
          ) : confirmKey === file.s3_key ? (
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => handleDelete(file)}
                className="text-xs text-red-400 hover:text-red-300 transition-colors"
              >
                delete
              </button>
              <button
                onClick={() => setConfirmKey(null)}
                className="text-xs text-gray-600 hover:text-gray-400 transition-colors"
              >
                cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmKey(file.s3_key)}
              className="opacity-0 group-hover:opacity-100 text-gray-700 hover:text-red-400 transition-all shrink-0"
              title="Delete file"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
