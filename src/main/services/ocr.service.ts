import path from 'node:path'
import { createWorker } from 'tesseract.js'

export interface OcrResult {
  text: string
  confidence: number
}

let workerPromise: Promise<Awaited<ReturnType<typeof createWorker>>> | null = null

async function getWorker() {
  if (!workerPromise) {
    workerPromise = createWorker('eng', 1, {
      logger: () => {},
    })
  }
  return workerPromise
}

export async function ocrImage(absolutePath: string): Promise<OcrResult> {
  const worker = await getWorker()
  const { data } = await worker.recognize(absolutePath)
  return { text: data.text.trim(), confidence: data.confidence }
}

export async function terminateWorker(): Promise<void> {
  if (workerPromise) {
    const worker = await workerPromise
    await worker.terminate()
    workerPromise = null
  }
}

export function isOcrSupported(filePath: string): boolean {
  const ext = path.extname(filePath).slice(1).toLowerCase()
  return ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tiff'].includes(ext)
}
