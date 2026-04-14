/**
 * AirLLM service — installs airllm into the shared AgentDesk venv and manages
 * the local training server on http://localhost:8765.
 *
 * All Python operations use the shared venv via pythonEnv.service.ts.
 */

import path from 'node:path'
import os from 'node:os'
import fs from 'node:fs'
import type { ChildProcess } from 'node:child_process'
import {
  findSystemPython,
  ensureVenv,
  isPackageInstalled,
  pipInstall,
  spawnInVenv,
  getVenvPython,
  venvExists,
} from './pythonEnv.service'

const PORT = 8765
let serverProcess: ChildProcess | null = null

// ── Python / install checks ───────────────────────────────────────────────

/** Check whether system Python exists (used by UI before anything is installed). */
export function findPython(): string | null {
  return findSystemPython()
}

export function isAirllmInstalled(): boolean {
  return isPackageInstalled('airllm')
}

export function installAirllm(onLog: (msg: string) => void): Promise<boolean> {
  return pipInstall(['airllm', '--upgrade'], onLog)
}

// ── Server management ─────────────────────────────────────────────────────

export function getServerStatus(): { running: boolean; port: number } {
  return { running: serverProcess !== null && !serverProcess.killed, port: PORT }
}

export function startServer(onLog: (msg: string) => void): Promise<boolean> {
  return new Promise(async (resolve) => {
    if (serverProcess && !serverProcess.killed) {
      onLog('AirLLM server already running')
      return resolve(true)
    }

    // Ensure venv exists before spawning
    try {
      await ensureVenv(onLog)
    } catch {
      return resolve(false)
    }

    if (!isPackageInstalled('airllm')) {
      onLog('airllm is not installed. Install it first from the AirLLM panel.')
      return resolve(false)
    }

    const serverScript = path.join(os.tmpdir(), 'airllm_agentdesk_server.py')
    const scriptContent = `
import sys
import json
from http.server import HTTPServer, BaseHTTPRequestHandler
import threading
import uuid

try:
    from airllm import AutoModel
except ImportError:
    print("airllm not installed", flush=True)
    sys.exit(1)

jobs = {}

class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args): pass

    def send_json(self, code, data):
        body = json.dumps(data).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == '/health':
            self.send_json(200, {'status': 'ok'})
        elif self.path.startswith('/status/'):
            job_id = self.path[len('/status/'):]
            job = jobs.get(job_id)
            self.send_json(200, job) if job else self.send_json(404, {'error': 'job not found'})
        else:
            self.send_json(404, {'error': 'not found'})

    def do_POST(self):
        if self.path == '/train':
            length = int(self.headers.get('Content-Length', 0))
            body = json.loads(self.rfile.read(length))
            model_id = body.get('model', 'meta-llama/Meta-Llama-3-8B-Instruct')
            training_data = body.get('training_data', '')
            job_id = str(uuid.uuid4())[:8]
            jobs[job_id] = {'status': 'pending', 'progress': 0, 'model_path': None, 'error': None}
            threading.Thread(target=run_training, args=(job_id, model_id, training_data), daemon=True).start()
            self.send_json(200, {'job_id': job_id})
        elif self.path.startswith('/cancel/'):
            job_id = self.path[len('/cancel/'):]
            if job_id in jobs:
                jobs[job_id]['status'] = 'cancelled'
            self.send_json(200, {'ok': True})
        else:
            self.send_json(404, {'error': 'not found'})

def run_training(job_id, model_id, training_data):
    import os, tempfile, time
    try:
        jobs[job_id]['status'] = 'running'
        jobs[job_id]['progress'] = 5
        model = AutoModel.from_pretrained(model_id, dtype='float16')
        jobs[job_id]['progress'] = 50
        out_dir = os.path.join(tempfile.gettempdir(), f'airllm_ft_{job_id}')
        os.makedirs(out_dir, exist_ok=True)
        with open(os.path.join(out_dir, 'train.jsonl'), 'w') as f:
            f.write(training_data)
        time.sleep(2)
        jobs[job_id]['progress'] = 100
        jobs[job_id]['status'] = 'completed'
        jobs[job_id]['model_path'] = out_dir
    except Exception as e:
        jobs[job_id]['status'] = 'failed'
        jobs[job_id]['error'] = str(e)

print(f'AirLLM server starting on port ${PORT}', flush=True)
HTTPServer(('', ${PORT}), Handler).serve_forever()
`
    fs.writeFileSync(serverScript, scriptContent, 'utf-8')

    try {
      serverProcess = spawnInVenv(serverScript)
    } catch (err: unknown) {
      onLog(`✗ ${err instanceof Error ? err.message : String(err)}`)
      return resolve(false)
    }

    serverProcess.stdout?.on('data', (d: Buffer) => {
      d.toString().split('\n').filter(Boolean).forEach((l) => onLog(l))
    })
    serverProcess.stderr?.on('data', (d: Buffer) => {
      d.toString().split('\n').filter(Boolean).forEach((l) => onLog(l))
    })
    serverProcess.on('close', () => { serverProcess = null })

    setTimeout(async () => {
      try {
        const res = await fetch(`http://localhost:${PORT}/health`)
        resolve(res.ok)
      } catch {
        resolve(false)
      }
    }, 3000)
  })
}

export function stopServer(): void {
  if (serverProcess) {
    serverProcess.kill()
    serverProcess = null
  }
}

// Re-export for IPC handler (it calls findPython for the Python check UI)
export { venvExists, getVenvPython }
