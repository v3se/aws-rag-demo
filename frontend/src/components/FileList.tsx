import { useEffect, useState } from 'react'
import { listDocuments, deleteDocument, type DocumentMetadata } from '../api/client'

interface Props {
  refreshTrigger: number  // increment this from outside to force a refresh
  onDeleteComplete?: () => void
}

export function FileList({ refreshTrigger, onDeleteComplete }: Props) {
  const [files, setFiles] = useState<DocumentMetadata[]>([])
  const [confirmKey, setConfirmKey] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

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
    <div className="flex flex-col gap-1">
      <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
        Uploaded Files
      </h2>
      {error && <p className="text-xs text-red-400">{error}</p>}
      {files.map(file => (
        <div
          key={file.s3_key}
          className="flex items-center gap-2 px-2 py-1.5 rounded-lg bg-gray-800/50 group"
        >
          <svg className="w-3.5 h-3.5 text-indigo-400 shrink-0" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd"
              d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z"
              clipRule="evenodd" />
          </svg>
          <span className="flex-1 text-xs text-gray-300 truncate" title={file.filename}>
            {file.filename}
          </span>

          {deleting === file.s3_key ? (
            <svg className="w-3.5 h-3.5 text-gray-500 animate-spin shrink-0" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" />
            </svg>
          ) : confirmKey === file.s3_key ? (
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => handleDelete(file)}
                className="text-red-400 hover:text-red-300 transition-colors"
                title="Confirm delete"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </button>
              <button
                onClick={() => setConfirmKey(null)}
                className="text-gray-500 hover:text-gray-300 transition-colors"
                title="Cancel"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmKey(file.s3_key)}
              className="opacity-0 group-hover:opacity-100 text-gray-500 hover:text-red-400 transition-all shrink-0"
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
