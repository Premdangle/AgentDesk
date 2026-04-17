/**
 * Extract plain text from Office / EPUB binary files using the shared venv.
 * Works without the RAG backend — spawns a tiny inline Python script.
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { getVenvPython, venvExists } from './pythonEnv.service'

export type OfficeFormat = 'docx' | 'xlsx' | 'xlsm' | 'xltx' | 'pptx' | 'pptm' | 'epub'

const SCRIPTS: Record<OfficeFormat, string> = {
  docx: `
import sys, json
import docx
doc = docx.Document(sys.argv[1])
parts = [p.text for p in doc.paragraphs if p.text.strip()]
for t in doc.tables:
  for r in t.rows:
    for c in r.cells:
      if c.text.strip(): parts.append(c.text.strip())
print(json.dumps("\\n\\n".join(parts)))
`,
  xlsx: `
import sys, json
import openpyxl
wb = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True)
secs = []
for name in wb.sheetnames:
  ws = wb[name]; rows = []
  for i, row in enumerate(ws.iter_rows(values_only=True)):
    if i >= 500: break
    s = "\\t".join("" if v is None else str(v) for v in row)
    if s.strip(): rows.append(s)
  if rows: secs.append(f"=== {name} ===\\n" + "\\n".join(rows))
wb.close()
print(json.dumps("\\n\\n".join(secs)))
`,
  xlsm: `
import sys, json
import openpyxl
wb = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True)
secs = []
for name in wb.sheetnames:
  ws = wb[name]; rows = []
  for i, row in enumerate(ws.iter_rows(values_only=True)):
    if i >= 500: break
    s = "\\t".join("" if v is None else str(v) for v in row)
    if s.strip(): rows.append(s)
  if rows: secs.append(f"=== {name} ===\\n" + "\\n".join(rows))
wb.close()
print(json.dumps("\\n\\n".join(secs)))
`,
  xltx: `
import sys, json
import openpyxl
wb = openpyxl.load_workbook(sys.argv[1], read_only=True, data_only=True)
secs = []
for name in wb.sheetnames:
  ws = wb[name]; rows = []
  for i, row in enumerate(ws.iter_rows(values_only=True)):
    if i >= 500: break
    s = "\\t".join("" if v is None else str(v) for v in row)
    if s.strip(): rows.append(s)
  if rows: secs.append(f"=== {name} ===\\n" + "\\n".join(rows))
wb.close()
print(json.dumps("\\n\\n".join(secs)))
`,
  pptx: `
import sys, json
from pptx import Presentation
prs = Presentation(sys.argv[1])
slides = []
for i, s in enumerate(prs.slides, 1):
  t = [sh.text.strip() for sh in s.shapes if hasattr(sh,"text") and sh.text.strip()]
  if t: slides.append(f"--- Slide {i} ---\\n" + "\\n".join(t))
print(json.dumps("\\n\\n".join(slides)))
`,
  pptm: `
import sys, json
from pptx import Presentation
prs = Presentation(sys.argv[1])
slides = []
for i, s in enumerate(prs.slides, 1):
  t = [sh.text.strip() for sh in s.shapes if hasattr(sh,"text") and sh.text.strip()]
  if t: slides.append(f"--- Slide {i} ---\\n" + "\\n".join(t))
print(json.dumps("\\n\\n".join(slides)))
`,
  epub: `
import sys, json, ebooklib
from ebooklib import epub
from html.parser import HTMLParser
class S(HTMLParser):
  def __init__(self): super().__init__(); self.p=[]
  def handle_data(self,d):
    if d.strip(): self.p.append(d.strip())
book = epub.read_epub(sys.argv[1])
chapters = []
for item in book.get_items_of_type(ebooklib.ITEM_DOCUMENT):
  parser=S(); parser.feed(item.get_content().decode("utf-8","replace"))
  t=" ".join(parser.p)
  if t.strip(): chapters.append(t)
print(json.dumps("\\n\\n".join(chapters)))
`,
}

export async function extractOfficeText(buffer: Buffer, ext: string): Promise<string> {
  const format = ext.toLowerCase().replace('.', '') as OfficeFormat
  const script = SCRIPTS[format]
  if (!script) throw new Error(`Unsupported format: ${ext}`)
  if (!venvExists()) throw new Error('Python venv not found. Set up the AI environment first.')

  const tmpDir = os.tmpdir()
  const tmpFile = path.join(tmpDir, `agentdesk_extract_${Date.now()}.${format}`)
  const scriptFile = path.join(tmpDir, `agentdesk_script_${Date.now()}.py`)

  try {
    fs.writeFileSync(tmpFile, buffer)
    fs.writeFileSync(scriptFile, script, 'utf-8')

    const out = execFileSync(getVenvPython(), [scriptFile, tmpFile], {
      timeout: 60_000,
      maxBuffer: 50 * 1024 * 1024, // 50 MB stdout
      encoding: 'utf-8',
    })

    return JSON.parse(out.trim()) as string
  } finally {
    try { fs.unlinkSync(tmpFile) } catch { /* ok */ }
    try { fs.unlinkSync(scriptFile) } catch { /* ok */ }
  }
}
