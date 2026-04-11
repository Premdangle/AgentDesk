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
/**
 * Export a training bundle — merges all JSONL files, agent memories,
 * system prompts, and project instructions into a single directory.
 * Returns the path to the export directory.
 */
export function exportTrainingBundle(workspacePath: string): { exportPath: string; totalExamples: number; files: string[] } {
  const exportDir = path.join(workspacePath, '.agentdesk', 'training-export')
  fs.mkdirSync(exportDir, { recursive: true })

  const exportedFiles: string[] = []
  let totalExamples = 0

  // 1. Merge all JSONL into one train.jsonl
  const dir = trainingDir(workspacePath)
  const trainJsonlPath = path.join(exportDir, 'train.jsonl')
  let allLines = ''
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl'))) {
      const content = fs.readFileSync(path.join(dir, f), 'utf-8')
      allLines += content
      totalExamples += content.split('\n').filter(Boolean).length
    }
  }
  fs.writeFileSync(trainJsonlPath, allLines, 'utf-8')
  exportedFiles.push('train.jsonl')

  // 2. Collect all agent system prompts and memories
  const agentsDir = path.join(workspacePath, '.agentdesk', 'agents')
  const agentData: Array<{ name: string; systemPrompt: string; memory: unknown }> = []
  if (fs.existsSync(agentsDir)) {
    for (const f of fs.readdirSync(agentsDir).filter((f) => f.endsWith('.json') && !f.endsWith('-memory.json'))) {
      try {
        const agent = JSON.parse(fs.readFileSync(path.join(agentsDir, f), 'utf-8'))
        if (!agent.name || !agent.systemPrompt) continue
        const memoryFile = path.join(agentsDir, `${agent.name}-memory.json`)
        let memory = null
        if (fs.existsSync(memoryFile)) {
          try { memory = JSON.parse(fs.readFileSync(memoryFile, 'utf-8')) } catch { /* ok */ }
        }
        agentData.push({ name: agent.name, systemPrompt: agent.systemPrompt, memory })
      } catch { /* skip */ }
    }
  }
  fs.writeFileSync(path.join(exportDir, 'agents.json'), JSON.stringify(agentData, null, 2), 'utf-8')
  exportedFiles.push('agents.json')

  // 3. Copy project instructions
  const instructionsPath = path.join(workspacePath, '.agentdesk', 'instructions.md')
  if (fs.existsSync(instructionsPath)) {
    fs.copyFileSync(instructionsPath, path.join(exportDir, 'instructions.md'))
    exportedFiles.push('instructions.md')
  }

  // 4. Generate README
  const readme = `# Training Data Export

Generated: ${new Date().toISOString()}
Workspace: ${path.basename(workspacePath)}
Total examples: ${totalExamples}
Agents: ${agentData.map((a) => a.name).join(', ') || 'none'}

## Files

- **train.jsonl** — All chat exchanges in OpenAI fine-tuning format
- **agents.json** — Agent system prompts and persistent memories
- **instructions.md** — Project-wide instructions (if exists)

## How to Use

### OpenAI Fine-Tuning
\`\`\`bash
# Upload the file
openai api files.create -f train.jsonl -p fine-tune

# Create a fine-tuning job
openai api fine_tuning.jobs.create -t file-xxx -m gpt-4o-mini-2024-07-18
\`\`\`

### Hugging Face / Axolotl
The JSONL format is compatible with most training frameworks.
Each line is: \`{"messages": [{"role": "system", ...}, {"role": "user", ...}, {"role": "assistant", ...}]}\`

### Ollama Custom Model
Use AgentDesk Settings → Ollama → "Train from Data" to create a custom local model.
`
  fs.writeFileSync(path.join(exportDir, 'README.md'), readme, 'utf-8')
  exportedFiles.push('README.md')

  return { exportPath: exportDir, totalExamples, files: exportedFiles }
}

export function clearTrainingData(workspacePath: string): void {
  const dir = trainingDir(workspacePath)
  if (!fs.existsSync(dir)) return
  for (const f of fs.readdirSync(dir)) {
    fs.unlinkSync(path.join(dir, f))
  }
}
