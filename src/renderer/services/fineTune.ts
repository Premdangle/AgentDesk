/**
 * Custom Training Backend integration.
 * Supports any HTTP server that implements the AgentDesk training API contract,
 * including AirLLM local servers and custom remote backends.
 *
 * API contract:
 *   POST   {serverUrl}/train          → { job_id: string }
 *   GET    {serverUrl}/status/{jobId} → { status, progress?, model_path?, error? }
 *   POST   {serverUrl}/cancel/{jobId} → 200 OK
 */

export interface FineTuneJob {
  id: string
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled'
  model: string
  fineTunedModelPath: string | null
  createdAt: number
  finishedAt: number | null
  progress: number | null  // 0–100
  error: string | null
}

/** Named backend presets */
export const BACKEND_PRESETS = [
  {
    id: 'custom',
    name: 'Custom HTTP server',
    url: '',
    description: 'Your own training server (any framework)',
    setupCommand: '',
    docsUrl: '',
  },
  {
    id: 'airllm',
    name: 'AirLLM (Local)',
    url: 'http://localhost:8765',
    description: 'Run large models on your Mac with minimal VRAM',
    setupCommand: 'pip install airllm && airllm-serve',
    docsUrl: 'https://github.com/lyogavin/airllm',
  },
]

/** Open-source base models available for fine-tuning */
export const FINE_TUNE_BASE_MODELS = [
  { id: 'meta-llama/Meta-Llama-3-8B-Instruct',  name: 'Llama 3 8B',    note: 'Fast, good for most tasks' },
  { id: 'meta-llama/Meta-Llama-3-70B-Instruct', name: 'Llama 3 70B',   note: 'Best quality, needs GPU' },
  { id: 'mistralai/Mistral-7B-Instruct-v0.3',   name: 'Mistral 7B',    note: 'Strong open-source EU model' },
  { id: 'microsoft/Phi-3-mini-4k-instruct',      name: 'Phi-3 Mini',    note: 'Small, runs on low compute' },
  { id: 'custom',                                name: 'Custom model…', note: 'Enter any HuggingFace model ID' },
]

function authHeaders(apiKey: string): Record<string, string> {
  const h: Record<string, string> = { 'Content-Type': 'application/json' }
  if (apiKey) h['Authorization'] = `Bearer ${apiKey}`
  return h
}

/**
 * Submit a fine-tuning job to the training server.
 * Returns the job ID.
 */
export async function submitFineTuneJob(
  serverUrl: string,
  apiKey: string,
  jsonlContent: string,
  model: string,
  workspaceName = ''
): Promise<string> {
  const url = serverUrl.replace(/\/$/, '')
  const res = await fetch(`${url}/train`, {
    method: 'POST',
    headers: authHeaders(apiKey),
    body: JSON.stringify({ model, training_data: jsonlContent, workspace: workspaceName }),
  })
  if (!res.ok) {
    const err = await res.text()
    throw new Error(`Submit failed (${res.status}): ${err}`)
  }
  const data = await res.json() as { job_id: string }
  return data.job_id
}

/**
 * Poll the status of a fine-tuning job.
 */
export async function getFineTuneJob(
  serverUrl: string,
  apiKey: string,
  jobId: string
): Promise<FineTuneJob> {
  const url = serverUrl.replace(/\/$/, '')
  const res = await fetch(`${url}/status/${jobId}`, {
    headers: authHeaders(apiKey),
  })
  if (!res.ok) throw new Error(`Status check failed: ${res.status}`)
  const data = await res.json() as {
    status: FineTuneJob['status']
    progress?: number
    model_path?: string
    error?: string
  }
  return {
    id: jobId,
    status: data.status,
    model: '',
    fineTunedModelPath: data.model_path ?? null,
    createdAt: Date.now(),
    finishedAt: data.status === 'completed' || data.status === 'failed' ? Date.now() : null,
    progress: data.progress ?? null,
    error: data.error ?? null,
  }
}

/**
 * Cancel a running fine-tuning job.
 */
export async function cancelFineTuneJob(
  serverUrl: string,
  apiKey: string,
  jobId: string
): Promise<void> {
  const url = serverUrl.replace(/\/$/, '')
  await fetch(`${url}/cancel/${jobId}`, {
    method: 'POST',
    headers: authHeaders(apiKey),
  })
}
