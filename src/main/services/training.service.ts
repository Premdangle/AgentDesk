/**
 * Training data collector.
 * When enabled, saves every chat exchange as JSONL in OpenAI fine-tuning format.
 * Data stored in .agentdesk/training/{agent}-{date}.jsonl
 */

import fs from 'node:fs'
import path from 'node:path'

export interface TrainingEntry {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>
}

function trainingDir(workspacePath: string): string {
  return path.join(workspacePath, '.agentdesk', 'training')
}

function trainingFile(workspacePath: string, agentName: string): string {
  const dir = trainingDir(workspacePath)
  fs.mkdirSync(dir, { recursive: true })
  const date = new Date().toISOString().slice(0, 10)
  return path.join(dir, `${agentName}-${date}.jsonl`)
}

/**
 * Append a training example (system + user + assistant) to the JSONL file.
 */
export function appendTrainingEntry(
  workspacePath: string,
  agentName: string,
  systemPrompt: string,
  userMessage: string,
  assistantMessage: string
): void {
  const entry: TrainingEntry = {
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
      { role: 'assistant', content: assistantMessage },
    ],
  }
  const fp = trainingFile(workspacePath, agentName)
  fs.appendFileSync(fp, JSON.stringify(entry) + '\n', 'utf-8')
}

/**
 * Append a multi-turn conversation as a training example.
 */
export function appendMultiTurnTraining(
  workspacePath: string,
  agentName: string,
  systemPrompt: string,
  turns: Array<{ role: 'user' | 'assistant'; content: string }>
): void {
  if (turns.length < 2) return
  const entry: TrainingEntry = {
    messages: [
      { role: 'system', content: systemPrompt },
      ...turns,
    ],
  }
  const fp = trainingFile(workspacePath, agentName)
  fs.appendFileSync(fp, JSON.stringify(entry) + '\n', 'utf-8')
}

/**
 * Get training data stats for a workspace.
 */
export function getTrainingStats(workspacePath: string): { files: string[]; totalExamples: number; totalSizeBytes: number } {
  const dir = trainingDir(workspacePath)
  if (!fs.existsSync(dir)) return { files: [], totalExamples: 0, totalSizeBytes: 0 }

  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')).sort()
  let totalExamples = 0
  let totalSizeBytes = 0

  for (const f of files) {
    const fp = path.join(dir, f)
    const stat = fs.statSync(fp)
    totalSizeBytes += stat.size
    const lines = fs.readFileSync(fp, 'utf-8').split('\n').filter(Boolean)
    totalExamples += lines.length
  }

  return { files, totalExamples, totalSizeBytes }
}

/**
 * Check if training collection is enabled for a workspace.
 */
export function isTrainingEnabled(workspacePath: string): boolean {
  try {
    const configPath = path.join(workspacePath, '.agentdesk', 'config.json')
    const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'))
    return !!config.settings?.trainingEnabled
  } catch {
    return false
  }
}

/**
 * Clear all training data for a workspace.
 */
export function clearTrainingData(workspacePath: string): void {
  const dir = trainingDir(workspacePath)
  if (!fs.existsSync(dir)) return
  for (const f of fs.readdirSync(dir)) {
    fs.unlinkSync(path.join(dir, f))
  }
}
