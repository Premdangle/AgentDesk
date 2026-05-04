import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'
import { execSync, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { pythonInstallHint } from '../lib/platform'

/**
 * Quivr — RAG framework.
 *
 * We install `quivr-core` in an isolated venv. Each ingest/ask call spawns a
 * Python one-shot script that builds a FAISS index under
 *   ~/.agentdesk/servers/quivr/index/
 * and persists it across runs so subsequent `ask()` calls don't re-ingest.
 *
 * The user supplies an OpenAI key via env (OPENAI_API_KEY) for embeddings,
 * unless they've configured a different LLM in quivr-core (advanced).
 */

const MANAGED_DIR = path.join(os.homedir(), '.agentdesk', 'servers', 'quivr')
const VENV_DIR    = path.join(MANAGED_DIR, '.venv')
const INDEX_DIR   = path.join(MANAGED_DIR, 'index')

let jobProc: ChildProcess | null = null

export interface QuivrStatus {
  installed:     boolean
  running:       boolean
  version:       string | null
  indexBuilt:    boolean
  ingestedFiles: number
}

function venvBin(name: string): string {
  return path.join(VENV_DIR, 'bin', name)
}

function findPython(): string {
  for (const p of ['python3', 'python3.12', 'python3.11', 'python3.10', 'python']) {
    try { execSync(`which ${p}`, { stdio: 'pipe' }); return p } catch {}
  }
  throw new Error(pythonInstallHint())
}

function _runCmd(cmd: string, cwd: string, onLog: (m: string) => void, timeout = 300_000): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn('bash', ['-c', cmd], { cwd, env: { ...process.env } })
    const timer = setTimeout(() => { proc.kill(); reject(new Error(`Timeout: ${cmd}`)) }, timeout)
    proc.stdout?.on('data', (d: Buffer) => onLog(d.toString()))
    proc.stderr?.on('data', (d: Buffer) => onLog(d.toString()))
    proc.on('close', (code) => {
      clearTimeout(timer)
      code === 0 ? resolve() : reject(new Error(`Command failed (${code}): ${cmd}`))
    })
  })
}

function countIngested(): number {
  try {
    const metaFile = path.join(INDEX_DIR, 'ingested.json')
    if (!fs.existsSync(metaFile)) return 0
    const meta = JSON.parse(fs.readFileSync(metaFile, 'utf8')) as { files?: string[] }
    return meta.files?.length ?? 0
  } catch { return 0 }
}

export function getStatus(): QuivrStatus {
  const installed = fs.existsSync(venvBin('python'))
  let version: string | null = null
  if (installed) {
    try {
      version = execSync(`"${venvBin('pip')}" show quivr-core 2>/dev/null | grep ^Version | awk '{print $2}'`, { encoding: 'utf8' }).trim() || null
    } catch {}
  }
  const indexBuilt = fs.existsSync(path.join(INDEX_DIR, 'index.faiss'))
  return { installed: installed && !!version, running: !!(jobProc && !jobProc.killed), version, indexBuilt, ingestedFiles: countIngested() }
}

export async function install(onLog: (m: string) => void): Promise<void> {
  fs.mkdirSync(MANAGED_DIR, { recursive: true })

  if (!fs.existsSync(venvBin('python'))) {
    const python = findPython()
    onLog(`Creating virtual environment with ${python}...\n`)
    await _runCmd(`"${python}" -m venv "${VENV_DIR}"`, MANAGED_DIR, onLog, 60_000)
  }

  onLog('Upgrading pip...\n')
  await _runCmd(`"${venvBin('pip')}" install --upgrade pip`, MANAGED_DIR, onLog, 60_000)

  onLog('Installing quivr-core + faiss-cpu + langchain-openai (several minutes)...\n')
  await _runCmd(`"${venvBin('pip')}" install quivr-core faiss-cpu langchain-openai`, MANAGED_DIR, onLog, 900_000)

  onLog('Quivr installation complete.\n')
}

export function ingest(params: { paths: string[] }, onLog: (m: string) => void): Promise<{ ok: boolean; error?: string; count?: number }> {
  return new Promise((resolve) => {
    if (jobProc && !jobProc.killed) {
      resolve({ ok: false, error: 'Another Quivr job is in progress.' })
      return
    }
    if (!fs.existsSync(venvBin('python'))) {
      resolve({ ok: false, error: 'Quivr is not installed. Click Install first.' })
      return
    }

    fs.mkdirSync(INDEX_DIR, { recursive: true })

    const driver = `
import os, sys, json, asyncio
from pathlib import Path

INDEX_DIR = ${JSON.stringify(INDEX_DIR)}
FILE_PATHS = ${JSON.stringify(params.paths)}

try:
    from quivr_core import Brain
except Exception as e:
    print(f"[error] Failed to import quivr_core: {e}", file=sys.stderr)
    sys.exit(2)

async def main():
    print(f"Ingesting {len(FILE_PATHS)} file(s)...", flush=True)
    existing = [f for f in FILE_PATHS if Path(f).is_file()]
    if not existing:
        print("[error] No valid files provided.", file=sys.stderr)
        sys.exit(3)
    brain = await Brain.afrom_files(name="agentdesk", file_paths=existing)
    # Persist to disk so subsequent 'ask' calls can reload it
    brain.save(INDEX_DIR)
    meta_path = Path(INDEX_DIR) / "ingested.json"
    meta_path.write_text(json.dumps({"files": [str(p) for p in existing]}))
    print(f"OK: {len(existing)} file(s) ingested.")

asyncio.run(main())
`

    onLog(`Ingesting ${params.paths.length} file(s)...\n`)
    jobProc = spawn(venvBin('python'), ['-c', driver], { cwd: MANAGED_DIR, env: { ...process.env } })
    jobProc.stdout?.on('data', (d: Buffer) => onLog(d.toString()))
    jobProc.stderr?.on('data', (d: Buffer) => onLog(d.toString()))
    jobProc.on('close', (code) => {
      jobProc = null
      if (code === 0) resolve({ ok: true, count: countIngested() })
      else resolve({ ok: false, error: `exit ${code}` })
    })
  })
}

export function ask(params: { question: string }, onLog: (m: string) => void): Promise<{ ok: boolean; answer?: string; error?: string }> {
  return new Promise((resolve) => {
    if (jobProc && !jobProc.killed) {
      resolve({ ok: false, error: 'Another Quivr job is in progress.' })
      return
    }
    if (!fs.existsSync(venvBin('python'))) {
      resolve({ ok: false, error: 'Quivr is not installed.' })
      return
    }
    if (!fs.existsSync(path.join(INDEX_DIR, 'index.faiss'))) {
      resolve({ ok: false, error: 'No index built yet. Ingest files first.' })
      return
    }

    const driver = `
import os, sys, asyncio
from quivr_core import Brain

INDEX_DIR = ${JSON.stringify(INDEX_DIR)}
QUESTION = ${JSON.stringify(params.question)}

async def main():
    brain = Brain.load(INDEX_DIR)
    resp = await brain.aask(QUESTION)
    print("[answer]", resp.answer if hasattr(resp, "answer") else resp)

asyncio.run(main())
`

    let collectedAnswer = ''
    const combinedLog = (m: string) => {
      onLog(m)
      const match = m.match(/\[answer\]\s*([\s\S]*)/i)
      if (match) collectedAnswer += match[1]
    }

    onLog(`Q: ${params.question}\n`)
    jobProc = spawn(venvBin('python'), ['-c', driver], { cwd: MANAGED_DIR, env: { ...process.env } })
    jobProc.stdout?.on('data', (d: Buffer) => combinedLog(d.toString()))
    jobProc.stderr?.on('data', (d: Buffer) => combinedLog(d.toString()))
    jobProc.on('close', (code) => {
      jobProc = null
      if (code === 0) resolve({ ok: true, answer: collectedAnswer.trim() })
      else resolve({ ok: false, error: `exit ${code}` })
    })
  })
}

export interface QuivrChunk {
  content: string
  source:  string
  score?:  number
}

/**
 * Retrieve top-k chunks from the index without invoking the LLM. Used for
 * context injection into the AgentDesk chat and for the `quivr_search` agent
 * tool. Returns an empty array when no index exists so callers can degrade
 * gracefully instead of throwing.
 */
export function search(params: { query: string; topK?: number }): Promise<{ ok: boolean; chunks?: QuivrChunk[]; error?: string }> {
  return new Promise((resolve) => {
    if (!fs.existsSync(venvBin('python'))) {
      resolve({ ok: false, error: 'Quivr is not installed.' })
      return
    }
    if (!fs.existsSync(path.join(INDEX_DIR, 'index.faiss'))) {
      resolve({ ok: true, chunks: [] })
      return
    }

    const topK = params.topK ?? 5
    const driver = `
import json, sys, asyncio
from quivr_core import Brain

INDEX_DIR = ${JSON.stringify(INDEX_DIR)}
QUERY = ${JSON.stringify(params.query)}
K = ${topK}

async def main():
    brain = Brain.load(INDEX_DIR)
    # quivr-core exposes the underlying vector store — use similarity_search
    # directly to skip the LLM round-trip.
    vs = getattr(brain, "vector_store", None) or getattr(brain, "_vector_store", None)
    if vs is None:
        print("__ERROR__ no vector_store attribute on Brain", file=sys.stderr)
        sys.exit(2)
    docs = vs.similarity_search(QUERY, k=K)
    out = []
    for d in docs:
        out.append({
            "content": getattr(d, "page_content", ""),
            "source":  (getattr(d, "metadata", {}) or {}).get("source", ""),
        })
    print("__CHUNKS__" + json.dumps(out))

asyncio.run(main())
`

    const proc = spawn(venvBin('python'), ['-c', driver], { cwd: MANAGED_DIR, env: { ...process.env } })
    let out = ''
    let err = ''
    const timer = setTimeout(() => { proc.kill(); resolve({ ok: false, error: 'Quivr search timed out (30s)' }) }, 30_000)
    proc.stdout?.on('data', (d: Buffer) => { out += d.toString() })
    proc.stderr?.on('data', (d: Buffer) => { err += d.toString() })
    proc.on('close', (code) => {
      clearTimeout(timer)
      if (code !== 0) { resolve({ ok: false, error: err.trim() || `exit ${code}` }); return }
      const match = out.match(/__CHUNKS__(.+)/)
      if (!match) { resolve({ ok: true, chunks: [] }); return }
      try {
        const chunks = JSON.parse(match[1]) as QuivrChunk[]
        resolve({ ok: true, chunks })
      } catch { resolve({ ok: true, chunks: [] }) }
    })
  })
}

export function clearIndex(): { ok: boolean } {
  try {
    if (fs.existsSync(INDEX_DIR)) {
      fs.rmSync(INDEX_DIR, { recursive: true, force: true })
    }
    return { ok: true }
  } catch { return { ok: false } }
}

export function cancel(): void {
  if (jobProc && !jobProc.killed) {
    jobProc.kill('SIGTERM')
    jobProc = null
  }
}
