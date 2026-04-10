import fs from 'node:fs'
import path from 'node:path'
import { getWorkspaceConfig } from './workspace.service'
import { listAgents, loadHistory, type AgentConfig, type AgentMessage } from './agent.service'
import { getIndex } from './indexer.service'
import { listTree, readFile, isTextFile, getMimeType } from './file.service'

// ── Markdown export ──────────────────────────────────────────────────────────

export function chatToMarkdown(agent: AgentConfig, messages: AgentMessage[]): string {
  const lines: string[] = [
    `# ${agent.displayName}`,
    '',
    `**Model:** ${agent.providerId} / ${agent.modelId}`,
    `**Exported:** ${new Date().toISOString()}`,
    '',
    '---',
    '',
    '## System Prompt',
    '',
    agent.systemPrompt,
    '',
    '---',
    '',
    '## Conversation',
    '',
  ]

  for (const msg of messages) {
    const role = msg.role === 'user' ? '**You**' : `**${agent.displayName}**`
    const time = new Date(msg.createdAt).toLocaleString()
    lines.push(`### ${role} — ${time}`)
    lines.push('')
    lines.push(msg.content)

    if (msg.attachments?.length) {
      lines.push('')
      lines.push('> Attached files: ' + msg.attachments.map((a) => `\`${a.relPath}\``).join(', '))
    }

    if (msg.toolCalls?.length) {
      lines.push('')
      lines.push('**Tool calls:**')
      for (const tc of msg.toolCalls) {
        const status = tc.isError ? '❌' : tc.approved === false ? '⛔' : '✅'
        lines.push(`- ${status} \`${tc.name}\` — ${JSON.stringify(tc.args)}`)
        if (tc.result) {
          const preview = tc.result.length > 200 ? tc.result.slice(0, 200) + '...' : tc.result
          lines.push(`  > ${preview.replace(/\n/g, '\n  > ')}`)
        }
      }
    }

    lines.push('')
    lines.push('---')
    lines.push('')
  }

  return lines.join('\n')
}

// ── PDF export (HTML template for printToPDF) ────────────────────────────────

export function chatToHtml(agent: AgentConfig, messages: AgentMessage[]): string {
  const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

  let html = `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
  body { font-family: -apple-system, sans-serif; max-width: 800px; margin: 40px auto; padding: 0 20px; color: #1a1a1a; font-size: 14px; line-height: 1.6; }
  h1 { font-size: 24px; border-bottom: 2px solid #e5e5e5; padding-bottom: 8px; }
  .meta { color: #666; font-size: 12px; margin-bottom: 24px; }
  .system { background: #f5f5f5; padding: 12px 16px; border-radius: 8px; margin-bottom: 24px; white-space: pre-wrap; font-size: 13px; }
  .msg { margin-bottom: 20px; }
  .msg-header { font-weight: 600; font-size: 12px; color: #666; margin-bottom: 4px; }
  .msg-user { background: #e8f0fe; padding: 10px 14px; border-radius: 12px; border-top-right-radius: 4px; }
  .msg-assistant { background: #f8f8f8; padding: 10px 14px; border-radius: 12px; border-top-left-radius: 4px; }
  .msg-content { white-space: pre-wrap; word-break: break-word; }
  .tool { background: #fafafa; border: 1px solid #e5e5e5; border-radius: 6px; padding: 8px 12px; margin-top: 8px; font-size: 12px; font-family: monospace; }
  hr { border: none; border-top: 1px solid #e5e5e5; margin: 16px 0; }
  code { background: #f0f0f0; padding: 2px 5px; border-radius: 3px; font-size: 12px; }
  pre { background: #f5f5f5; padding: 12px; border-radius: 6px; overflow-x: auto; font-size: 12px; }
</style></head><body>
<h1>${escape(agent.displayName)}</h1>
<div class="meta">${agent.providerId} / ${agent.modelId} — Exported ${new Date().toLocaleString()}</div>
<div class="system"><strong>System Prompt:</strong>\n${escape(agent.systemPrompt)}</div>
<hr>`

  for (const msg of messages) {
    const cls = msg.role === 'user' ? 'msg-user' : 'msg-assistant'
    const label = msg.role === 'user' ? 'You' : agent.displayName
    const time = new Date(msg.createdAt).toLocaleString()
    html += `<div class="msg"><div class="msg-header">${escape(label)} — ${time}</div><div class="${cls}"><div class="msg-content">${escape(msg.content)}</div></div>`
    if (msg.toolCalls?.length) {
      for (const tc of msg.toolCalls) {
        html += `<div class="tool">${tc.isError ? '❌' : '✅'} ${escape(tc.name)} ${escape(JSON.stringify(tc.args))}</div>`
      }
    }
    html += `</div>`
  }

  html += '</body></html>'
  return html
}

// ── Training JSONL (OpenAI fine-tuning format) ───────────────────────────────

export function agentsToTrainingJsonl(workspacePath: string): string {
  const agents = listAgents(workspacePath)
  const lines: string[] = []

  for (const agent of agents) {
    const history = loadHistory(workspacePath, agent.name)
    if (history.length < 2) continue

    const messages: Array<{ role: string; content: string }> = [
      { role: 'system', content: agent.systemPrompt },
    ]

    for (const msg of history) {
      if (msg.role === 'user' || msg.role === 'assistant') {
        messages.push({ role: msg.role, content: msg.content })
      }
    }

    // Split into training examples (pairs of user+assistant)
    for (let i = 1; i < messages.length; i += 2) {
      if (messages[i]?.role === 'user' && messages[i + 1]?.role === 'assistant') {
        const example = {
          messages: [
            messages[0], // system
            messages[i], // user
            messages[i + 1], // assistant
          ],
        }
        lines.push(JSON.stringify(example))
      }
    }
  }

  return lines.join('\n')
}

// ── Context bundle (full workspace knowledge) ────────────────────────────────

export function buildContextBundle(
  workspacePath: string,
  agentName?: string,
  includeFiles?: string[]
): string {
  const config = getWorkspaceConfig(workspacePath)
  const index = getIndex(workspacePath)
  const agents = listAgents(workspacePath)

  const sections: string[] = [
    '# Context Bundle',
    '',
    `**Workspace:** ${config.workspaceName}`,
    `**Path:** ${workspacePath}`,
    `**Exported:** ${new Date().toISOString()}`,
    '',
  ]

  // Workspace file summary
  if (index) {
    sections.push('## File Index')
    sections.push('')
    sections.push(`Total files: ${index.totalFiles}`)
    sections.push('')
    const ocrCount = Object.values(index.files).filter((f) => f.ocrConfidence != null).length
    const pdfCount = Object.values(index.files).filter((f) => f.pdfNumPages != null).length
    if (ocrCount) sections.push(`- ${ocrCount} images with OCR text`)
    if (pdfCount) sections.push(`- ${pdfCount} PDFs with extracted text`)
    sections.push('')

    // File tree
    sections.push('### Files')
    sections.push('```')
    const tree = listTree(workspacePath)
    sections.push(renderTreeText(tree, 0))
    sections.push('```')
    sections.push('')
  }

  // Agent configs
  sections.push('## Agents')
  sections.push('')
  for (const agent of agents) {
    sections.push(`### ${agent.displayName}`)
    sections.push(`- **Model:** ${agent.providerId} / ${agent.modelId}`)
    sections.push(`- **System Prompt:**`)
    sections.push('```')
    sections.push(agent.systemPrompt)
    sections.push('```')
    sections.push('')
  }

  // Selected agent conversation
  if (agentName) {
    const agent = agents.find((a) => a.name === agentName)
    if (agent) {
      const history = loadHistory(workspacePath, agentName)
      sections.push(`## Conversation: ${agent.displayName}`)
      sections.push('')
      for (const msg of history.slice(-30)) {
        const role = msg.role === 'user' ? 'User' : agent.displayName
        sections.push(`**${role}:**`)
        sections.push(msg.content.slice(0, 2000))
        sections.push('')
      }
    }
  }

  // Include specific file contents
  if (includeFiles?.length) {
    sections.push('## File Contents')
    sections.push('')
    for (const relPath of includeFiles) {
      try {
        const absPath = path.join(workspacePath, relPath)
        const mime = getMimeType(absPath)
        if (isTextFile(mime)) {
          const content = fs.readFileSync(absPath, 'utf-8')
          sections.push(`### ${relPath}`)
          sections.push('```')
          sections.push(content.slice(0, 10000))
          if (content.length > 10000) sections.push(`\n... (${content.length} chars total)`)
          sections.push('```')
          sections.push('')
        }
      } catch { /* skip unreadable */ }
    }
  }

  // Include cached text from index (OCR + PDF)
  if (index) {
    const cachedFiles = Object.values(index.files).filter((f) => f.textCache)
    if (cachedFiles.length > 0) {
      sections.push('## Extracted Text (OCR / PDF)')
      sections.push('')
      for (const file of cachedFiles) {
        sections.push(`### ${file.relPath}`)
        if (file.ocrConfidence != null) sections.push(`*OCR confidence: ${file.ocrConfidence}%*`)
        if (file.pdfNumPages != null) sections.push(`*PDF pages: ${file.pdfNumPages}*`)
        sections.push('```')
        sections.push(file.textCache!.slice(0, 5000))
        sections.push('```')
        sections.push('')
      }
    }
  }

  return sections.join('\n')
}

function renderTreeText(nodes: Array<{ name: string; isDirectory: boolean; children?: unknown[] }>, depth: number): string {
  return nodes.map((n) => {
    const indent = '  '.repeat(depth)
    const prefix = n.isDirectory ? '📁 ' : '📄 '
    const children = n.isDirectory && n.children
      ? '\n' + renderTreeText(n.children as typeof nodes, depth + 1)
      : ''
    return `${indent}${prefix}${n.name}${children}`
  }).join('\n')
}
