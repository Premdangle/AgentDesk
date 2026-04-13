import fs from 'node:fs'
import path from 'node:path'
// @ts-expect-error - pdf-parse types are incomplete
import pdfParse from 'pdf-parse'

export interface PdfResult {
  text: string
  numPages: number
}

export async function extractPdf(absolutePath: string): Promise<PdfResult> {
  const buffer = fs.readFileSync(absolutePath)
  const data = await pdfParse(buffer)
  return {
    text: data.text?.trim() ?? '',
    numPages: data.numpages ?? 0,
  }
}

export async function extractPdfFromBuffer(buffer: Buffer): Promise<PdfResult> {
  const data = await pdfParse(buffer)
  return {
    text: data.text?.trim() ?? '',
    numPages: data.numpages ?? 0,
  }
}

export function isPdfSupported(filePath: string): boolean {
  return path.extname(filePath).toLowerCase() === '.pdf'
}
