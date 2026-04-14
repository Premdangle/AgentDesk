/**
 * LangChain / LangGraph service — installs packages into the shared AgentDesk venv
 * and manages the local server on http://localhost:8766.
 *
 * All Python operations use the shared venv via pythonEnv.service.ts.
 *
 * Server exposes:
 *   GET  /health
 *   GET  /chains                     → list available chain files
 *   POST /chains/{name}/invoke       → run chain with { input }
 *   GET  /graphs                     → list available graph files
 *   POST /graphs/{name}/invoke       → run graph with { input }
 *
 * Users add chains/graphs by dropping Python files into:
 *   .agentdesk/langchain/chains/{name}.py   (must define: chain = ...)
 *   .agentdesk/langchain/graphs/{name}.py   (must define: graph = ...)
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
} from './pythonEnv.service'

const PORT = 8766
let serverProcess: ChildProcess | null = null

// ── Python / install checks ───────────────────────────────────────────────

export function findPython(): string | null {
  return findSystemPython()
}

export function isLangchainInstalled(): boolean {
  return isPackageInstalled('langchain') && isPackageInstalled('langgraph')
}

export function installLangchain(onLog: (msg: string) => void): Promise<boolean> {
  return pipInstall(
    [
      'langchain',
      'langgraph',
      'langchain-community',
      'langchain-openai',
      'langchain-anthropic',
      '--upgrade',
    ],
    onLog,
  )
}

// ── Example chain / graph files ───────────────────────────────────────────

function ensureExamples(workspacePath: string): void {
  const base = path.join(workspacePath, '.agentdesk', 'langchain')
  const chainsDir = path.join(base, 'chains')
  const graphsDir = path.join(base, 'graphs')
  fs.mkdirSync(chainsDir, { recursive: true })
  fs.mkdirSync(graphsDir, { recursive: true })

  const exampleChain = path.join(chainsDir, 'summarize.py')
  if (!fs.existsSync(exampleChain)) {
    fs.writeFileSync(exampleChain, `"""
Example LangChain chain: summarize text.

The variable 'chain' must be defined at module level.
It must be a LangChain Runnable (chain, prompt | llm, etc.).
The chain receives the 'input' field from the request body.
"""
import os
from langchain_openai import ChatOpenAI
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser

prompt = ChatPromptTemplate.from_messages([
    ("system", "You are a helpful assistant. Summarize the following text concisely."),
    ("human", "{input}"),
])

llm = ChatOpenAI(model="gpt-4o-mini", api_key=os.getenv("OPENAI_API_KEY", ""))

chain = prompt | llm | StrOutputParser()
`, 'utf-8')
  }

  const exampleGraph = path.join(graphsDir, 'research_agent.py')
  if (!fs.existsSync(exampleGraph)) {
    fs.writeFileSync(exampleGraph, `"""
Example LangGraph graph: simple research agent with tool calling.

The variable 'graph' must be a compiled LangGraph graph (StateGraph.compile()).
It receives 'input' from the request body as the initial message.
"""
import os
from typing import Annotated, TypedDict
from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage
from langgraph.graph import StateGraph, END
from langgraph.graph.message import add_messages

class State(TypedDict):
    messages: Annotated[list, add_messages]

llm = ChatOpenAI(model="gpt-4o-mini", api_key=os.getenv("OPENAI_API_KEY", ""))

def agent_node(state: State):
    response = llm.invoke(state["messages"])
    return {"messages": [response]}

builder = StateGraph(State)
builder.add_node("agent", agent_node)
builder.set_entry_point("agent")
builder.add_edge("agent", END)

graph = builder.compile()
`, 'utf-8')
  }
}

// ── Server management ─────────────────────────────────────────────────────

export function getServerStatus(): { running: boolean; port: number } {
  return { running: serverProcess !== null && !serverProcess.killed, port: PORT }
}

export function startServer(workspacePath: string, onLog: (msg: string) => void): Promise<boolean> {
  return new Promise(async (resolve) => {
    if (serverProcess && !serverProcess.killed) {
      onLog('LangChain server already running')
      return resolve(true)
    }

    // Ensure venv exists before spawning
    try {
      await ensureVenv(onLog)
    } catch {
      return resolve(false)
    }

    if (!isLangchainInstalled()) {
      onLog('langchain/langgraph are not installed. Install them first from the LangChain panel.')
      return resolve(false)
    }

    // Write example files
    try { ensureExamples(workspacePath) } catch { /* non-fatal */ }

    const chainsDir = path.join(workspacePath, '.agentdesk', 'langchain', 'chains')
    const graphsDir = path.join(workspacePath, '.agentdesk', 'langchain', 'graphs')

    const serverScript = path.join(os.tmpdir(), 'langchain_agentdesk_server.py')
    const scriptContent = `
import sys
import os
import json
import importlib.util
import traceback
from http.server import HTTPServer, BaseHTTPRequestHandler

CHAINS_DIR = ${JSON.stringify(chainsDir)}
GRAPHS_DIR = ${JSON.stringify(graphsDir)}
PORT = ${PORT}

def load_module(filepath):
    spec = importlib.util.spec_from_file_location("_agentdesk_mod", filepath)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

def list_py_files(directory):
    if not os.path.isdir(directory):
        return []
    return [f[:-3] for f in os.listdir(directory) if f.endswith('.py') and not f.startswith('_')]

class Handler(BaseHTTPRequestHandler):
    def log_message(self, format, *args): pass

    def send_json(self, code, data):
        body = json.dumps(data, default=str).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(body)

    def read_body(self):
        length = int(self.headers.get('Content-Length', 0))
        return json.loads(self.rfile.read(length)) if length else {}

    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type, Authorization')
        self.end_headers()

    def do_GET(self):
        if self.path == '/health':
            self.send_json(200, {'status': 'ok', 'port': PORT})
        elif self.path == '/chains':
            self.send_json(200, {'chains': list_py_files(CHAINS_DIR)})
        elif self.path == '/graphs':
            self.send_json(200, {'graphs': list_py_files(GRAPHS_DIR)})
        else:
            self.send_json(404, {'error': 'not found'})

    def do_POST(self):
        try:
            parts = [p for p in self.path.strip('/').split('/') if p]
            if len(parts) == 3 and parts[2] == 'invoke' and parts[0] in ('chains', 'graphs'):
                kind = parts[0]
                name = parts[1]
                body = self.read_body()
                user_input = body.get('input', '')

                base_dir = CHAINS_DIR if kind == 'chains' else GRAPHS_DIR
                filepath = os.path.join(base_dir, f'{name}.py')
                if not os.path.exists(filepath):
                    return self.send_json(404, {'error': f'{kind[:-1]} "{name}" not found'})

                mod = load_module(filepath)
                obj = getattr(mod, 'chain' if kind == 'chains' else 'graph', None)
                if obj is None:
                    attr = 'chain' if kind == 'chains' else 'graph'
                    return self.send_json(500, {'error': f'No {attr} variable defined in {name}.py'})

                if kind == 'chains':
                    result = obj.invoke({'input': user_input})
                else:
                    from langchain_core.messages import HumanMessage
                    result = obj.invoke({'messages': [HumanMessage(content=user_input)]})
                    msgs = result.get('messages', [])
                    result = msgs[-1].content if msgs and hasattr(msgs[-1], 'content') else str(result)

                self.send_json(200, {'output': result})
            else:
                self.send_json(404, {'error': 'not found'})
        except Exception as e:
            self.send_json(500, {'error': str(e), 'trace': traceback.format_exc()})

print(f'LangChain/LangGraph server starting on port {PORT}', flush=True)
print(f'Chains: {CHAINS_DIR}', flush=True)
print(f'Graphs: {GRAPHS_DIR}', flush=True)
HTTPServer(('', PORT), Handler).serve_forever()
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
    }, 3500)
  })
}

export function stopServer(): void {
  if (serverProcess) {
    serverProcess.kill()
    serverProcess = null
  }
}
