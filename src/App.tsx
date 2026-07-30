import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CanvasStage } from './canvas/CanvasStage'
import { studioChatClient, type UidrDocument } from './chat/studioChatClient'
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
  const [uidr, setUidr] = useState<UidrDocument | null>(null)
  const [apiReady, setApiReady] = useState(false)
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
      setUidr(await studioChatClient.connect())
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

    if (!uidr || !apiReady) {
      replaceMessage(workingId, {
        role: 'error',
        text: 'The workspace is unavailable. Try again shortly.',
        pending: false,
      })
      return
    }

    setIsWorking(true)
    try {
      const result = await studioChatClient.send({ prompt: text, selectedIds, uidr })
      setUidr(result.uidr)
      replaceMessage(workingId, { text: result.message, pending: false })
    } catch (error) {
      replaceMessage(workingId, {
        role: 'error',
        text: error instanceof Error ? error.message : 'The change could not be applied.',
        pending: false,
      })
    } finally {
      setIsWorking(false)
    }
  }, [apiReady, isWorking, prompt, replaceMessage, selectedIds, uidr])

  return (
    <main className="app-shell">
      <BrandLogo />
      <CanvasStage />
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
