/**
 * OpenAI Fine-Tuning integration.
 * Upload training data → create fine-tuning job → track progress.
 */

export interface FineTuneJob {
  id: string
  status: 'validating_files' | 'queued' | 'running' | 'succeeded' | 'failed' | 'cancelled'
  model: string
  fine_tuned_model: string | null
  created_at: number
  finished_at: number | null
  trained_tokens: number | null
  error: { message: string } | null
}

/**
 * Upload a JSONL file to OpenAI for fine-tuning.
 */
export async function uploadTrainingFile(apiKey: string, jsonlContent: string): Promise<string> {
  const blob = new Blob([jsonlContent], { type: 'application/jsonl' })
  const formData = new FormData()
  formData.append('file', blob, 'train.jsonl')
  formData.append('purpose', 'fine-tune')

  const res = await fetch('https://api.openai.com/v1/files', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}` },
    body: formData,
  })

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`Upload failed (${res.status}): ${err}`)
  }

  const data = await res.json() as { id: string }
  return data.id
}

/**
 * Create a fine-tuning job.
 */
export async function createFineTuneJob(
  apiKey: string,
  fileId: string,
  baseModel = 'gpt-4o-mini-2024-07-18',
  suffix?: string
): Promise<FineTuneJob> {
  const body: Record<string, unknown> = {
    training_file: fileId,
    model: baseModel,
  }
  if (suffix) body.suffix = suffix

  const res = await fetch('https://api.openai.com/v1/fine_tuning/jobs', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    const err = await res.text()
    throw new Error(`Create job failed (${res.status}): ${err}`)
  }

  return res.json() as Promise<FineTuneJob>
}

/**
 * Get fine-tuning job status.
 */
export async function getFineTuneJob(apiKey: string, jobId: string): Promise<FineTuneJob> {
  const res = await fetch(`https://api.openai.com/v1/fine_tuning/jobs/${jobId}`, {
    headers: { 'Authorization': `Bearer ${apiKey}` },
  })

  if (!res.ok) throw new Error(`Get job failed: ${res.status}`)
  return res.json() as Promise<FineTuneJob>
}

/**
 * List recent fine-tuning jobs.
 */
export async function listFineTuneJobs(apiKey: string, limit = 10): Promise<FineTuneJob[]> {
  const res = await fetch(`https://api.openai.com/v1/fine_tuning/jobs?limit=${limit}`, {
    headers: { 'Authorization': `Bearer ${apiKey}` },
  })

  if (!res.ok) throw new Error(`List jobs failed: ${res.status}`)
  const data = await res.json() as { data: FineTuneJob[] }
  return data.data
}

/**
 * Cancel a fine-tuning job.
 */
export async function cancelFineTuneJob(apiKey: string, jobId: string): Promise<void> {
  await fetch(`https://api.openai.com/v1/fine_tuning/jobs/${jobId}/cancel`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}` },
  })
}

/** Available base models for fine-tuning */
export const FINE_TUNE_BASE_MODELS = [
  { id: 'gpt-4o-mini-2024-07-18', name: 'GPT-4o Mini (cheapest)', cost: '$0.30/1M tokens' },
  { id: 'gpt-4o-2024-08-06', name: 'GPT-4o (best quality)', cost: '$2.50/1M tokens' },
  { id: 'gpt-3.5-turbo-0125', name: 'GPT-3.5 Turbo (legacy)', cost: '$0.80/1M tokens' },
]
