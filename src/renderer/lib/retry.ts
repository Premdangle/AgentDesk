/**
 * Retry with exponential backoff for transient API errors.
 */

export interface RetryOptions {
  maxAttempts?: number
  baseDelayMs?: number
  maxDelayMs?: number
  retryableStatusCodes?: number[]
}

const DEFAULT_OPTIONS: Required<RetryOptions> = {
  maxAttempts: 3,
  baseDelayMs: 1000,
  maxDelayMs: 15000,
  retryableStatusCodes: [429, 500, 502, 503, 504],
}

function isRetryableError(err: unknown, statusCodes: number[]): boolean {
  if (err instanceof Error) {
    // Check for status code in error message (common pattern in fetch errors)
    for (const code of statusCodes) {
      if (err.message.includes(String(code))) return true
    }
    // Network errors
    if (err.message.includes('fetch failed') || err.message.includes('ECONNRESET')) return true
  }
  return false
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  options?: RetryOptions
): Promise<T> {
  const opts = { ...DEFAULT_OPTIONS, ...options }

  for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
    try {
      return await fn()
    } catch (err) {
      if (attempt === opts.maxAttempts || !isRetryableError(err, opts.retryableStatusCodes)) {
        throw err
      }

      const delay = Math.min(
        opts.baseDelayMs * Math.pow(2, attempt - 1) + Math.random() * 500,
        opts.maxDelayMs
      )
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }

  // Should never reach here, but TypeScript needs it
  throw new Error('Retry exhausted')
}
