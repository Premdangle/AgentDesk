/**
 * OpenCode HTTP client.
 *
 * When OpenCode is running, AgentDesk delegates chat requests to the
 * OpenCode server instead of calling the AI provider directly.
 *
 * API flow:
 *  1. GET /session?directory=<workspacePath> — find existing session or…
 *  2. POST /session { title, ... }           — create one
 *  3. (new session only) replay AgentDesk chat history into the session
 *  4. POST /session/:id/prompt_async         — send current message
 *  5. GET  /event (SSE)                      — stream message.part.delta events
 *  6. Yield text deltas until session.idle
 */

export interface OpenCodeSession {
  id: string
  title: string
}

export interface ChatHistoryMessage {
  role: 'user' | 'assistant'
  content: string
}

export class OpenCodeClient {
  private baseUrl: string
  // workspace path → session id
  private sessions = new Map<string, string>()
  private eventSource: EventSource | null = null

  constructor(port: number) {
    this.baseUrl = `http://localhost:${port}`
  }

  setPort(port: number) {
    this.baseUrl = `http://localhost:${port}`
    this.sessions.clear()
    this.disconnectSSE()
  }

  // ── Session management ─────────────────────────────────────────────

  /**
   * Get a cached session or create a fresh one.
   * Returns { sessionID, isNew } so the caller knows whether to replay history.
   */
  private async getOrCreateSession(workspacePath: string): Promise<{ sessionID: string; isNew: boolean }> {
    const cached = this.sessions.get(workspacePath)
    if (cached) return { sessionID: cached, isNew: false }

    // Try to find an existing OpenCode session for this workspace directory
    try {
      const resp = await fetch(
        `${this.baseUrl}/session?directory=${encodeURIComponent(workspacePath)}&roots=true&limit=1`,
        { signal: AbortSignal.timeout(5000) },
      )
      if (resp.ok) {
        const list = (await resp.json()) as Array<{ id: string }>
        if (list.length > 0) {
          this.sessions.set(workspacePath, list[0].id)
          return { sessionID: list[0].id, isNew: false }
        }
      }
    } catch { /* fall through to create */ }

    // Create a new session
    const createResp = await fetch(`${this.baseUrl}/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(5000),
    })
    if (!createResp.ok) throw new Error(`Failed to create OpenCode session: ${createResp.status}`)
    const session = (await createResp.json()) as { id: string }
    this.sessions.set(workspacePath, session.id)
    return { sessionID: session.id, isNew: true }
  }

  clearSession(workspacePath: string) {
    this.sessions.delete(workspacePath)
  }

  // ── Send message + stream response ────────────────────────────────

  /**
   * Send a message to OpenCode and stream the AI response as text deltas.
   * On a brand-new session, replays `history` (existing AgentDesk chat) first
   * so OpenCode has full context of the prior conversation.
   */
  async *sendMessage(
    workspacePath: string,
    text: string,
    history: ChatHistoryMessage[] = [],
    signal?: AbortSignal,
  ): AsyncGenerator<string> {
    const { sessionID, isNew } = await this.getOrCreateSession(workspacePath)

    // 1. Connect SSE event stream (if not already connected)
    const eventStream = this.connectSSE(signal)

    // 2. On a new session, replay existing chat history as context
    //    We send a single synthetic user message that summarises prior turns,
    //    then wait for the session to go idle before sending the real prompt.
    if (isNew && history.length > 0) {
      const historyBlock = this.buildHistoryBlock(history)
      await this.firePromptAsync(sessionID, historyBlock)
      // Wait for OpenCode to finish processing the history (no streaming needed)
      await this.waitForIdle(sessionID, eventStream, signal)
    }

    // 3. Fire the real user message
    const promptFired = await this.firePromptAsync(sessionID, text, workspacePath)
    if (!promptFired) {
      // Session stale — clear and retry with a fresh one (no history replay since it's second attempt)
      this.sessions.delete(workspacePath)
      const { sessionID: newID } = await this.getOrCreateSession(workspacePath)
      await this.firePromptAsync(newID, text)
      yield* this.streamUntilIdle(newID, eventStream, signal)
      return
    }

    // 4. Yield text deltas from the SSE stream until session goes idle
    yield* this.streamUntilIdle(sessionID, eventStream, signal)
  }

  /** Format AgentDesk chat history into a context block for OpenCode. */
  private buildHistoryBlock(history: ChatHistoryMessage[]): string {
    const lines = history
      .filter((m) => m.content.trim())
      .map((m) => `[${m.role.toUpperCase()}]: ${m.content.trim()}`)
      .join('\n\n')
    return (
      `<conversation_history>\n` +
      `The following is the existing conversation history from AgentDesk. ` +
      `Use this as context for the conversation going forward.\n\n` +
      lines +
      `\n</conversation_history>\n\n` +
      `Acknowledge you have received the conversation history above and are ready to continue.`
    )
  }

  /** POST /session/:id/prompt_async — returns true on success, false on 404. */
  private async firePromptAsync(sessionID: string, text: string, _workspacePath?: string): Promise<boolean> {
    const resp = await fetch(`${this.baseUrl}/session/${sessionID}/prompt_async`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parts: [{ type: 'text', text }] }),
      signal: AbortSignal.timeout(10000),
    })
    if (resp.status === 404) return false
    if (!resp.ok) throw new Error(`OpenCode prompt failed: ${resp.status}`)
    return true
  }

  /** Drain SSE events until session.idle — used when replaying history. */
  private async waitForIdle(
    sessionID: string,
    events: AsyncIterable<OpenCodeEvent>,
    signal?: AbortSignal,
  ): Promise<void> {
    for await (const event of events) {
      if (signal?.aborted) return
      if (event.type === 'session.idle') {
        const props = event.properties as { sessionID: string }
        if (props.sessionID === sessionID) return
      }
      if (event.type === 'session.error') {
        const props = event.properties as { sessionID: string }
        if (props.sessionID === sessionID) return // swallow — history replay errors are non-fatal
      }
    }
  }

  private async *streamUntilIdle(
    sessionID: string,
    events: AsyncIterable<OpenCodeEvent>,
    signal?: AbortSignal,
  ): AsyncGenerator<string> {
    for await (const event of events) {
      if (signal?.aborted) return

      if (event.type === 'message.part.delta') {
        const props = event.properties as PartDeltaProps
        if (props.sessionID === sessionID && props.field === 'text') {
          yield props.delta
        }
        continue
      }

      // Session went idle → done
      if (event.type === 'session.idle') {
        const props = event.properties as { sessionID: string }
        if (props.sessionID === sessionID) return
      }

      // Error
      if (event.type === 'session.error') {
        const props = event.properties as { sessionID: string; error?: { message?: string } }
        if (props.sessionID === sessionID) {
          throw new Error(props.error?.message ?? 'OpenCode session error')
        }
      }
    }
  }

  // ── SSE connection ─────────────────────────────────────────────────

  private sseQueue: OpenCodeEvent[] = []
  private sseResolvers: Array<(event: OpenCodeEvent | null) => void> = []
  private sseDone = false

  private connectSSE(signal?: AbortSignal): AsyncIterable<OpenCodeEvent> {
    // Reuse existing connection if alive
    if (!this.eventSource || this.eventSource.readyState === EventSource.CLOSED) {
      this.sseQueue = []
      this.sseResolvers = []
      this.sseDone = false

      const es = new EventSource(`${this.baseUrl}/event`)
      this.eventSource = es

      es.onmessage = (e) => {
        try {
          const parsed = JSON.parse(e.data) as OpenCodeEvent
          if (this.sseResolvers.length > 0) {
            this.sseResolvers.shift()!(parsed)
          } else {
            this.sseQueue.push(parsed)
          }
        } catch { /* skip malformed */ }
      }

      es.onerror = () => {
        this.sseDone = true
        for (const r of this.sseResolvers) r(null)
        this.sseResolvers = []
      }

      signal?.addEventListener('abort', () => {
        es.close()
        this.sseDone = true
        for (const r of this.sseResolvers) r(null)
        this.sseResolvers = []
      })
    }

    const self = this
    return {
      [Symbol.asyncIterator](): AsyncIterator<OpenCodeEvent> {
        return {
          next(): Promise<IteratorResult<OpenCodeEvent>> {
            if (self.sseQueue.length > 0) {
              return Promise.resolve({ value: self.sseQueue.shift()!, done: false })
            }
            if (self.sseDone) {
              return Promise.resolve({ value: undefined as unknown as OpenCodeEvent, done: true })
            }
            return new Promise<IteratorResult<OpenCodeEvent>>((resolve) => {
              self.sseResolvers.push((event) => {
                if (event === null) resolve({ value: undefined as unknown as OpenCodeEvent, done: true })
                else resolve({ value: event, done: false })
              })
            })
          },
        }
      },
    }
  }

  disconnectSSE() {
    if (this.eventSource) {
      this.eventSource.close()
      this.eventSource = null
    }
    this.sseDone = true
    for (const r of this.sseResolvers) r(null)
    this.sseResolvers = []
    this.sseQueue = []
  }
}

interface OpenCodeEvent {
  type: string
  properties: unknown
}

interface PartDeltaProps {
  sessionID: string
  messageID: string
  partID: string
  field: string
  delta: string
}

// Singleton instance, port updated when OpenCode starts
export const openCodeClient = new OpenCodeClient(7742)
