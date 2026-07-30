import { Minus, Send, TerminalSquare } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

export interface TerminalMessage {
  id: string
  role: 'agent' | 'user' | 'error'
  text: string
  pending?: boolean
}

interface FloatingAgentTerminalProps {
  messages: TerminalMessage[]
  prompt: string
  disabled: boolean
  busy: boolean
  onPromptChange: (value: string) => void
  onSubmit: () => void
}

interface TerminalWindowState {
  x: number
  y: number
  minimized: boolean
}

interface DragState {
  pointerX: number
  pointerY: number
  windowX: number
  windowY: number
}

const STORAGE_KEY = 'copperplate.agent-terminal'
const TERMINAL_SIZE = 380
const MINIMIZED_SIZE = 48
const VIEWPORT_MARGIN = 20

function defaultWindowState(): TerminalWindowState {
  return {
    x: Math.max(VIEWPORT_MARGIN, window.innerWidth - TERMINAL_SIZE - 28),
    y: Math.max(VIEWPORT_MARGIN, window.innerHeight - TERMINAL_SIZE - 28),
    minimized: false,
  }
}

function readWindowState(): TerminalWindowState {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (!stored) return defaultWindowState()
    const parsed = JSON.parse(stored) as Partial<TerminalWindowState>
    if (!Number.isFinite(parsed.x) || !Number.isFinite(parsed.y)) return defaultWindowState()
    return { x: parsed.x as number, y: parsed.y as number, minimized: Boolean(parsed.minimized) }
  } catch {
    return defaultWindowState()
  }
}

function clampPosition(x: number, y: number, minimized: boolean) {
  const size = minimized ? MINIMIZED_SIZE : TERMINAL_SIZE
  return {
    x: Math.min(Math.max(VIEWPORT_MARGIN, x), Math.max(VIEWPORT_MARGIN, window.innerWidth - size - VIEWPORT_MARGIN)),
    y: Math.min(Math.max(VIEWPORT_MARGIN, y), Math.max(VIEWPORT_MARGIN, window.innerHeight - size - VIEWPORT_MARGIN)),
  }
}

export function FloatingAgentTerminal({
  messages,
  prompt,
  disabled,
  busy,
  onPromptChange,
  onSubmit,
}: FloatingAgentTerminalProps) {
  const [windowState, setWindowState] = useState<TerminalWindowState>(readWindowState)
  const [dragState, setDragState] = useState<DragState | null>(null)
  const logRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(windowState))
  }, [windowState])

  useEffect(() => {
    const onResize = () => {
      setWindowState((current) => ({
        ...current,
        ...clampPosition(current.x, current.y, false),
      }))
    }
    window.addEventListener('resize', onResize)
    onResize()
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (!dragState) return

    const onPointerMove = (event: PointerEvent) => {
      const next = clampPosition(
        dragState.windowX + event.clientX - dragState.pointerX,
        dragState.windowY + event.clientY - dragState.pointerY,
        false,
      )
      setWindowState((current) => ({ ...current, ...next }))
    }
    const onPointerUp = () => setDragState(null)

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp, { once: true })
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }
  }, [dragState])

  useEffect(() => {
    const log = logRef.current
    if (log) log.scrollTop = log.scrollHeight
  }, [messages])

  const startDrag = (event: ReactPointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).closest('button')) return
    event.preventDefault()
    setDragState({
      pointerX: event.clientX,
      pointerY: event.clientY,
      windowX: windowState.x,
      windowY: windowState.y,
    })
  }

  const setMinimized = (minimized: boolean) => {
    setWindowState((current) => ({
      ...current,
      minimized,
      ...clampPosition(current.x, current.y, false),
    }))
    if (!minimized) window.setTimeout(() => inputRef.current?.focus(), 0)
  }

  const terminalStyle = { left: windowState.x, top: windowState.y }
  const launcherStyle = {
    left: windowState.x + TERMINAL_SIZE - MINIMIZED_SIZE,
    top: windowState.y,
  }

  if (windowState.minimized) {
    return (
      <button
        type="button"
        className="terminal-launcher"
        style={launcherStyle}
        aria-label="Restore agent terminal"
        onClick={() => setMinimized(false)}
      >
        <TerminalSquare size={21} strokeWidth={1.7} />
      </button>
    )
  }

  return (
    <section className="agent-terminal" style={terminalStyle} aria-label="Agent terminal">
      <header className="terminal-titlebar" onPointerDown={startDrag}>
        <span>AGENT TERMINAL</span>
        <button type="button" aria-label="Minimize agent terminal" onClick={() => setMinimized(true)}>
          <Minus size={17} />
        </button>
      </header>

      <div className="terminal-log" ref={logRef} role="log" aria-live="polite">
        {messages.map((message) => (
          <div className={`terminal-message terminal-message--${message.role}`} key={message.id}>
            <span className="terminal-prompt">{message.role === 'user' ? 'user>' : 'agent>'}</span>
            <span>{message.text}</span>
            {message.pending && <span className="terminal-cursor" aria-hidden="true" />}
          </div>
        ))}
      </div>

      <form
        className="terminal-composer"
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
      >
        <span aria-hidden="true">&gt;</span>
        <textarea
          ref={inputRef}
          rows={1}
          value={prompt}
          disabled={disabled || busy}
          aria-label="Message the agent"
          placeholder={disabled ? 'Workspace unavailable' : 'Describe the page you want…'}
          onChange={(event) => onPromptChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              onSubmit()
            }
          }}
        />
        <button
          type="submit"
          aria-label="Send message"
          disabled={disabled || busy || !prompt.trim()}
        >
          <Send size={16} />
        </button>
      </form>
    </section>
  )
}
