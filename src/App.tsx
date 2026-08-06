import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CanvasStage } from './canvas/CanvasStage'
import { studioChatClient, type ChatMessage, type ChatStreamEvent } from './chat/studioChatClient'
import { BrandLogo } from './components/BrandLogo'
import {
  FloatingAgentTerminal,
  type TerminalMessage,
} from './components/FloatingAgentTerminal'

const INITIAL_MESSAGES: TerminalMessage[] = [
  {
    id: 'welcome',
    role: 'agent',
    text: 'What would you like to change on the page?',
  },
]

export function App() {
  const [apiReady, setApiReady] = useState(false)
  const [previewRevision, setPreviewRevision] = useState('boot')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [prompt, setPrompt] = useState('')
  const [messages, setMessages] = useState<TerminalMessage[]>(INITIAL_MESSAGES)
  const [isWorking, setIsWorking] = useState(false)
  const selectedIdsRef = useRef(selectedIds)

  const addConnectionError = useCallback(() => {
    setMessages((current) =>
      current.some((message) => message.id === 'connection-error')
        ? current
        : [
            ...current,
            {
              id: 'connection-error',
              role: 'error',
              text: "I can't reach the workspace right now. Please try again shortly.",
            },
          ],
    )
  }, [])

  const connectWorkspace = useCallback(async () => {
    try {
      const session = await studioChatClient.connect()
      setMessages(session.messages.map(toTerminalMessage))
      setPreviewRevision(session.project?.version ?? `blank-${session.id}`)
      setApiReady(true)
      setMessages((current) => current.filter((message) => message.id !== 'connection-error'))
    } catch {
      setApiReady(false)
      addConnectionError()
    }
  }, [addConnectionError])

  useEffect(() => {
    void connectWorkspace()
  }, [connectWorkspace])

  const broadcastSelection = useCallback((nodeIds: string[]) => {
    document.querySelectorAll<HTMLIFrameElement>('iframe[data-preview-frame]').forEach((frame) => {
      frame.contentWindow?.postMessage(
        { source: 'copperplate-studio', type: 'selection', nodeIds },
        window.location.origin,
      )
    })
  }, [])

  useEffect(() => {
    broadcastSelection(selectedIds)
  }, [broadcastSelection, selectedIds])

  useLayoutEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      const message = event.data as Record<string, unknown>
      if (message?.source !== 'copperplate-preview') return

      if (message.type === 'preview:ready') {
        broadcastSelection(selectedIdsRef.current)
        return
      }

      if (message.type !== 'selection' && message.type !== 'preview:selection') return
      if (['render', 'resize', 'scroll'].includes(String(message.reason))) return

      const payload = (message.payload as Record<string, unknown> | undefined) ?? {}
      const nodeIds = (payload.nodeIds ?? message.nodeIds) as string[] | undefined
      const nextNodeIds = nodeIds ?? []
      selectedIdsRef.current = nextNodeIds
      setSelectedIds(nextNodeIds)
    }

    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [broadcastSelection])

  const replaceMessage = useCallback((id: string, replacement: Partial<TerminalMessage>) => {
    setMessages((current) =>
      current.map((message) => (message.id === id ? { ...message, ...replacement } : message)),
    )
  }, [])

  const clearPreviewSelection = useCallback((revision: string) => {
    selectedIdsRef.current = []
    setSelectedIds([])
    setPreviewRevision(revision)
  }, [])

  const downloadSource = useCallback((url: string, filename: string) => {
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.hidden = true
    document.body.append(link)
    link.click()
    link.remove()
  }, [])

  const submitIntent = useCallback(async () => {
    const text = prompt.trim()
    if (!text || isWorking) return

    const requestId = Date.now().toString(36)
    const workingId = `working-${requestId}`
    setPrompt('')
    setMessages((current) => [
      ...current,
      { id: `user-${requestId}`, role: 'user', text },
      { id: workingId, role: 'agent', text: 'Working on the page…', pending: true },
    ])

    if (!apiReady) {
      replaceMessage(workingId, {
        role: 'error',
        text: 'The workspace is unavailable. Try again shortly.',
        pending: false,
      })
      return
    }

    setIsWorking(true)
    try {
      let streamedText = ''
      await studioChatClient.send({ prompt: text, selectedIds }, (event) => {
        handleStreamEvent(
          event,
          workingId,
          (value) => {
            streamedText += value
            replaceMessage(workingId, { text: streamedText, pending: true })
          },
          replaceMessage,
          setPreviewRevision,
          clearPreviewSelection,
          downloadSource,
        )
      })
    } catch (error) {
      replaceMessage(workingId, {
        role: 'error',
        text: error instanceof Error ? error.message : 'The change could not be applied.',
        pending: false,
      })
    } finally {
      setIsWorking(false)
    }
  }, [apiReady, clearPreviewSelection, downloadSource, isWorking, prompt, replaceMessage, selectedIds])

  return (
    <main className="app-shell">
      <BrandLogo />
      <CanvasStage previewRevision={previewRevision} />
      <FloatingAgentTerminal
        messages={messages}
        prompt={prompt}
        disabled={!apiReady}
        busy={isWorking}
        onPromptChange={setPrompt}
        onSubmit={() => void submitIntent()}
      />
    </main>
  )
}

function toTerminalMessage(message: ChatMessage): TerminalMessage {
  return {
    id: message.id,
    role: message.role === 'assistant' ? 'agent' : message.role,
    text: message.text,
  }
}

function handleStreamEvent(
  event: ChatStreamEvent,
  workingId: string,
  appendText: (value: string) => void,
  replaceMessage: (id: string, replacement: Partial<TerminalMessage>) => void,
  setPreviewRevision: (version: string) => void,
  clearPreviewSelection: (revision: string) => void,
  downloadSource: (url: string, filename: string) => void,
) {
  switch (event.type) {
    case 'status':
      replaceMessage(workingId, { text: event.message, pending: true })
      break
    case 'text.delta':
      appendText(event.delta)
      break
    case 'message.completed':
      replaceMessage(workingId, {
        text: event.message.text,
        role: event.message.role === 'error' ? 'error' : 'agent',
        pending: false,
      })
      break
    case 'error':
      replaceMessage(workingId, { text: event.message.text, role: 'error', pending: false })
      break
    case 'project.updated':
      setPreviewRevision(event.project.version)
      break
    case 'project.cleared':
      clearPreviewSelection(event.revision)
      break
    case 'export.ready':
      replaceMessage(workingId, { text: 'Preparing the source download…', pending: true })
      downloadSource(event.url, event.filename)
      break
  }
}
