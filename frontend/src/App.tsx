import { useState } from 'react'
import { ChatWindow } from './components/ChatWindow'
import { DocumentUpload } from './components/DocumentUpload'

export default function App() {
  const [documentReady, setDocumentReady] = useState(false)

  return (
    <div className="flex flex-col h-screen bg-gray-950 text-gray-100">
      <header className="px-6 py-4 border-b border-gray-800">
        <h1 className="text-xl font-semibold">AWS RAG Demo</h1>
      </header>

      <main className="flex flex-1 overflow-hidden">
        <aside className="w-72 border-r border-gray-800 p-4 flex flex-col gap-4">
          <DocumentUpload onUploadComplete={() => setDocumentReady(true)} />
          {documentReady && (
            <p className="text-sm text-green-400">
              Document uploaded — ingestion started. You can start chatting.
            </p>
          )}
        </aside>

        <section className="flex-1 flex flex-col overflow-hidden">
          <ChatWindow />
        </section>
      </main>
    </div>
  )
}
