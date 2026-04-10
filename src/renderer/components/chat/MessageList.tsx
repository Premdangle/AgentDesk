import { useEffect, useRef, useMemo } from 'react'
import { ScrollArea } from '../ui/scroll-area'
import { MessageBubble } from './MessageBubble'
import { useChatStore } from '../../stores/chatStore'
import { useAgentStore } from '../../stores/agentStore'
import { PROVIDER_MAP } from '../../constants/providers'

export function MessageList() {
  const { messages } = useChatStore()
  const activeAgent = useAgentStore((s) => s.activeAgent)
  const bottomRef = useRef<HTMLDivElement>(null)

  const agentColor = useMemo(() => {
    const provider = activeAgent ? PROVIDER_MAP.get(activeAgent.providerId as never) : null
    return provider?.color ?? '#888'
  }, [activeAgent?.providerId])

  const agentInitial = useMemo(() => {
    return activeAgent?.displayName?.[0]?.toUpperCase() ?? 'A'
  }, [activeAgent?.displayName])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  return (
    <ScrollArea className="flex-1 px-4">
      <div className="py-6 space-y-5 max-w-3xl mx-auto">
        {messages.map((message) => (
          <MessageBubble
            key={message.id}
            message={message}
            agentColor={agentColor}
            agentInitial={agentInitial}
          />
        ))}
        <div ref={bottomRef} />
      </div>
    </ScrollArea>
  )
}
