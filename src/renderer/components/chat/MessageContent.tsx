import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { useState } from 'react'
import { Copy, Check, ChevronDown, ChevronRight, Brain } from 'lucide-react'
import { cn } from '../../lib/utils'

interface Props {
  content: string
  isStreaming?: boolean
}

/** Split content into thinking blocks and regular text segments */
function parseThinkingBlocks(content: string): Array<{ type: 'text' | 'thinking'; content: string }> {
  const segments: Array<{ type: 'text' | 'thinking'; content: string }> = []
  const regex = /<thinking>([\s\S]*?)(?:<\/thinking>|$)/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = regex.exec(content)) !== null) {
    // Text before the thinking block
    if (match.index > lastIndex) {
      const text = content.slice(lastIndex, match.index).trim()
      if (text) segments.push({ type: 'text', content: text })
    }
    // The thinking block itself
    const thinkingContent = match[1].trim()
    if (thinkingContent) segments.push({ type: 'thinking', content: thinkingContent })
    lastIndex = match.index + match[0].length
  }

  // Remaining text after last thinking block
  if (lastIndex < content.length) {
    const text = content.slice(lastIndex).trim()
    if (text) segments.push({ type: 'text', content: text })
  }

  // No thinking blocks found — return as single text segment
  if (segments.length === 0) {
    segments.push({ type: 'text', content })
  }

  return segments
}

function ThinkingBlock({ content, isStreaming }: { content: string; isStreaming?: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const Icon = expanded ? ChevronDown : ChevronRight

  return (
    <div className="my-2 rounded-lg border border-cyan-500/30 bg-cyan-500/5 overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1.5 w-full px-3 py-1.5 text-xs font-medium text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/10 transition-colors"
      >
        <Brain className="w-3 h-3" />
        <span>Reasoning</span>
        <Icon className="w-3 h-3 ml-auto" />
        {isStreaming && <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-pulse" />}
      </button>
      {expanded && (
        <div className="px-3 pb-2 text-xs text-[var(--color-muted-foreground)] leading-relaxed border-t border-cyan-500/20">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>
            {content}
          </ReactMarkdown>
        </div>
      )}
    </div>
  )
}

export function MessageContent({ content, isStreaming }: Props) {
  const segments = parseThinkingBlocks(content)
  const hasThinking = segments.some((s) => s.type === 'thinking')

  // If there are thinking blocks, render them separately
  if (hasThinking) {
    return (
      <div className="msg-content">
        {segments.map((segment, i) =>
          segment.type === 'thinking' ? (
            <ThinkingBlock
              key={i}
              content={segment.content}
              isStreaming={isStreaming && i === segments.length - 1}
            />
          ) : (
            <MarkdownContent key={i} content={segment.content} />
          )
        )}
        {isStreaming && segments[segments.length - 1]?.type !== 'thinking' && (
          <span className="inline-block w-0.5 h-4 bg-current animate-pulse ml-0.5 align-text-bottom" />
        )}
      </div>
    )
  }

  return (
    <div className="msg-content">
      <MarkdownContent content={content} />
      {isStreaming && (
        <span className="inline-block w-0.5 h-4 bg-current animate-pulse ml-0.5 align-text-bottom" />
      )}
    </div>
  )
}

function MarkdownContent({ content }: { content: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        h1: ({ children }) => <h1 className="text-xl font-bold mt-4 mb-2 pb-1 border-b border-[var(--color-border)]">{children}</h1>,
        h2: ({ children }) => <h2 className="text-lg font-semibold mt-4 mb-2 pb-1 border-b border-[var(--color-border)]">{children}</h2>,
        h3: ({ children }) => <h3 className="text-base font-semibold mt-3 mb-1">{children}</h3>,
        h4: ({ children }) => <h4 className="text-sm font-semibold mt-2 mb-1">{children}</h4>,
        p: ({ children }) => <p className="my-2 leading-relaxed text-sm">{children}</p>,
        ul: ({ children }) => <ul className="my-2 ml-4 space-y-1 list-disc text-sm">{children}</ul>,
        ol: ({ children }) => <ol className="my-2 ml-4 space-y-1 list-decimal text-sm">{children}</ol>,
        li: ({ children }) => <li className="leading-relaxed">{children}</li>,
        blockquote: ({ children }) => (
          <blockquote className="my-2 pl-3 border-l-2 border-[var(--color-primary)] text-sm text-[var(--color-muted-foreground)] italic">
            {children}
          </blockquote>
        ),
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noreferrer" className="text-[var(--color-primary)] underline underline-offset-2 hover:opacity-80">
            {children}
          </a>
        ),
        strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
        em: ({ children }) => <em className="italic">{children}</em>,
        hr: () => <hr className="my-4 border-[var(--color-border)]" />,
        table: ({ children }) => (
          <div className="my-3 overflow-x-auto rounded-md border border-[var(--color-border)]">
            <table className="w-full text-xs">{children}</table>
          </div>
        ),
        thead: ({ children }) => <thead className="bg-[var(--color-muted)] text-[var(--color-muted-foreground)]">{children}</thead>,
        th: ({ children }) => <th className="px-3 py-1.5 text-left font-semibold border-b border-[var(--color-border)]">{children}</th>,
        td: ({ children }) => <td className="px-3 py-1.5 border-b border-[var(--color-border)]">{children}</td>,
        img: ({ src, alt }) => (
          <img src={src} alt={alt ?? ''} className="my-2 max-w-full rounded-md" />
        ),
        code({ className, children, ...props }) {
          const match = /language-(\w+)/.exec(className || '')
          const codeStr = String(children).replace(/\n$/, '')
          const isBlock = !!match || codeStr.includes('\n')
          if (!isBlock) {
            return (
              <code
                className="px-1.5 py-0.5 rounded bg-[var(--color-muted)] text-[13px] font-mono text-[var(--color-foreground)]"
                {...props}
              >
                {children}
              </code>
            )
          }
          return <CodeBlock language={match?.[1]} code={codeStr} />
        },
        pre({ children }) { return <>{children}</> },
      }}
    >
      {content}
    </ReactMarkdown>
  )
}

function CodeBlock({ language, code }: { language?: string; code: string }) {
  const [copied, setCopied] = useState(false)
  function copy() {
    navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }
  return (
    <div className="relative group rounded-lg overflow-hidden my-3 border border-[var(--color-border)]">
      <div className="flex items-center justify-between px-3 py-1.5 bg-[var(--color-muted)] border-b border-[var(--color-border)]">
        <span className="text-[11px] text-[var(--color-muted-foreground)] font-mono uppercase tracking-wide">{language ?? 'text'}</span>
        <button
          onClick={copy}
          className={cn(
            'flex items-center gap-1 text-[11px] transition-colors',
            copied ? 'text-green-500' : 'text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]'
          )}
        >
          {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto bg-[var(--color-muted)]/50 text-[13px] leading-relaxed font-mono">
        <code>{code}</code>
      </pre>
    </div>
  )
}
