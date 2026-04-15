import { spawn, execSync } from 'child_process'
import * as fs from 'fs'
import * as https from 'https'
import * as http from 'http'
import * as path from 'path'
import * as os from 'os'

const MANAGED_DIR = path.join(os.homedir(), '.agentdesk', 'servers', 'stable-diffusion')
const MODELS_DIR = path.join(os.homedir(), '.agentdesk', 'sd-models')
const CONFIG_PATH = path.join(os.homedir(), '.agentdesk', 'sd-config.json')

// ── Model Catalog ──────────────────────────────────────────────────────────────

export interface SDModelEntry {
  id: string
  name: string
  description: string
  tags: string[]
  sizeGB: number
  filename: string
  url: string
  homepage: string
  architecture: 'SD 1.x' | 'SD 2.x' | 'SDXL'
}

export const SD_MODEL_CATALOG: SDModelEntry[] = [
  {
    id: 'sd-1.5',
    name: 'Stable Diffusion 1.5',
    description: 'The standard base model. Best compatibility with LoRAs, embeddings, and community resources. Great starting point.',
    tags: ['base', 'general', 'recommended'],
    sizeGB: 4.27,
    filename: 'v1-5-pruned-emaonly.safetensors',
    url: 'https://huggingface.co/runwayml/stable-diffusion-v1-5/resolve/main/v1-5-pruned-emaonly.safetensors',
    homepage: 'https://huggingface.co/runwayml/stable-diffusion-v1-5',
    architecture: 'SD 1.x',
  },
  {
    id: 'sd-1.4',
    name: 'Stable Diffusion 1.4',
    description: 'Original CompVis release. Slightly lower quality than 1.5 but historically significant and well-tested.',
    tags: ['base', 'classic'],
    sizeGB: 4.27,
    filename: 'sd-v1-4.ckpt',
    url: 'https://huggingface.co/CompVis/stable-diffusion-v-1-4-original/resolve/main/sd-v1-4.ckpt',
    homepage: 'https://huggingface.co/CompVis/stable-diffusion-v-1-4-original',
    architecture: 'SD 1.x',
  },
  {
    id: 'sd-2.1',
    name: 'Stable Diffusion 2.1',
    description: 'Improved over 1.x — better prompt following, higher default resolution (768px). Less LoRA support than 1.5.',
    tags: ['base', 'high-res'],
    sizeGB: 5.21,
    filename: 'v2-1_768-ema-pruned.safetensors',
    url: 'https://huggingface.co/stabilityai/stable-diffusion-2-1/resolve/main/v2-1_768-ema-pruned.safetensors',
    homepage: 'https://huggingface.co/stabilityai/stable-diffusion-2-1',
    architecture: 'SD 2.x',
  },
  {
    id: 'dreamshaper-8',
    name: 'DreamShaper 8',
    description: 'One of the most popular fine-tunes. Excellent for portraits, fantasy art, and general illustration. Very versatile.',
    tags: ['artistic', 'portraits', 'popular', 'fantasy'],
    sizeGB: 2.13,
    filename: 'dreamshaper_8.safetensors',
    url: 'https://civitai.com/api/download/models/128713?type=Model&format=SafeTensor&size=pruned&fp=fp16',
    homepage: 'https://civitai.com/models/4384/dreamshaper',
    architecture: 'SD 1.x',
  },
  {
    id: 'realistic-vision-v6',
    name: 'Realistic Vision V6',
    description: 'Best-in-class photorealism fine-tune. Exceptional for lifelike portraits, people, and scenes.',
    tags: ['photorealistic', 'people', 'popular'],
    sizeGB: 2.13,
    filename: 'realisticVisionV60B1_v51HyperVAE.safetensors',
    url: 'https://civitai.com/api/download/models/245598?type=Model&format=SafeTensor&size=pruned&fp=fp16',
    homepage: 'https://civitai.com/models/4201/realistic-vision-v60-b1',
    architecture: 'SD 1.x',
  },
  {
    id: 'openjourney-v4',
    name: 'OpenJourney V4',
    description: 'Fine-tuned on Midjourney outputs. Produces highly stylized, aesthetically rich images with minimal prompting.',
    tags: ['artistic', 'midjourney-style', 'aesthetic'],
    sizeGB: 2.13,
    filename: 'openjourney-v4.ckpt',
    url: 'https://huggingface.co/prompthero/openjourney-v4/resolve/main/openjourney-v4.ckpt',
    homepage: 'https://huggingface.co/prompthero/openjourney-v4',
    architecture: 'SD 1.x',
  },
  {
    id: 'sdxl-base-1.0',
    name: 'Stable Diffusion XL 1.0',
    description: 'Next-generation base model. Higher resolution (1024px natively), better composition, stronger text rendering.',
    tags: ['xl', 'high-res', 'base', 'recommended'],
    sizeGB: 6.94,
    filename: 'sd_xl_base_1.0.safetensors',
    url: 'https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/resolve/main/sd_xl_base_1.0.safetensors',
    homepage: 'https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0',
    architecture: 'SDXL',
  },
  {
    id: 'juggernaut-xl',
    name: 'Juggernaut XL v9',
    description: 'Top-rated SDXL fine-tune. Best photorealism on SDXL — incredible detail for people, skin, clothing.',
    tags: ['xl', 'photorealistic', 'people', 'popular'],
    sizeGB: 6.46,
    filename: 'juggernautXL_v9Rdphoto2Lightning.safetensors',
    url: 'https://civitai.com/api/download/models/357609?type=Model&format=SafeTensor&size=full&fp=fp16',
    homepage: 'https://civitai.com/models/133005/juggernaut-xl',
    architecture: 'SDXL',
  },
]

// Track active download abort controllers
const activeDownloads = new Map<string, (() => void)>()

export interface DownloadedModel {
  id: string
  filename: string
  filePath: string
  sizeBytes: number
  downloadedAt: number
}

export function getCatalog(): SDModelEntry[] {
  return SD_MODEL_CATALOG
}

export function listDownloadedModels(): DownloadedModel[] {
  if (!fs.existsSync(MODELS_DIR)) return []
  return fs.readdirSync(MODELS_DIR)
    .filter(f => f.endsWith('.safetensors') || f.endsWith('.ckpt') || f.endsWith('.pt'))
    .map(f => {
      const fp = path.join(MODELS_DIR, f)
      const stat = fs.statSync(fp)
      const catalog = SD_MODEL_CATALOG.find(m => m.filename === f)
      return {
        id: catalog?.id ?? f,
        filename: f,
        filePath: fp,
        sizeBytes: stat.size,
        downloadedAt: stat.mtimeMs,
      }
    })
}

export function downloadModel(
  modelId: string,
  onProgress: (pct: number, downloaded: number, total: number) => void,
  onLog: (m: string) => void
): Promise<string> {
  const model = SD_MODEL_CATALOG.find(m => m.id === modelId)
  if (!model) return Promise.reject(new Error(`Unknown model: ${modelId}`))

  fs.mkdirSync(MODELS_DIR, { recursive: true })
  const destPath = path.join(MODELS_DIR, model.filename)

  // Already downloaded — return immediately
  if (fs.existsSync(destPath)) {
    const size = fs.statSync(destPath).size
    if (size > 100_000_000) { // > 100 MB = probably complete
      onLog(`Model already downloaded: ${destPath}`)
      return Promise.resolve(destPath)
    }
    // Partial file — delete and re-download
    fs.unlinkSync(destPath)
  }

  return new Promise((resolve, reject) => {
    onLog(`Downloading ${model.name} (${model.sizeGB} GB)…`)
    onLog(`Source: ${model.url}`)

    let aborted = false
    let currentReq: http.ClientRequest | null = null

    function cancel() {
      aborted = true
      currentReq?.destroy()
      try { if (fs.existsSync(destPath)) fs.unlinkSync(destPath) } catch {}
      reject(new Error('Download cancelled'))
    }

    activeDownloads.set(modelId, cancel)

    function doRequest(url: string, redirects = 0) {
      if (aborted) return
      if (redirects > 5) { reject(new Error('Too many redirects')); return }

      const parsed = new URL(url)
      const lib = parsed.protocol === 'https:' ? https : http
      currentReq = lib.get(url, {
        headers: {
          'User-Agent': 'AgentDesk/1.0 (model downloader)',
        },
      }, (res) => {
        // Follow redirects
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          doRequest(res.headers.location, redirects + 1)
          return
        }
        if (res.statusCode !== 200) {
          reject(new Error(`HTTP ${res.statusCode} for ${url}`))
          return
        }

        const total = parseInt(res.headers['content-length'] ?? '0', 10)
        let downloaded = 0
        const out = fs.createWriteStream(destPath)

        res.on('data', (chunk: Buffer) => {
          if (aborted) return
          downloaded += chunk.length
          out.write(chunk)
          if (total > 0) {
            const pct = Math.round((downloaded / total) * 100)
            onProgress(pct, downloaded, total)
          }
        })

        res.on('end', () => {
          out.end()
          if (!aborted) {
            activeDownloads.delete(modelId)
            onLog(`✓ Download complete: ${model.filename}`)
            resolve(destPath)
          }
        })

        res.on('error', (e) => { out.destroy(); reject(e) })
        out.on('error', (e) => reject(e))
      })

      currentReq.on('error', (e) => {
        if (!aborted) reject(e)
      })
    }

    doRequest(model.url)
  })
}

export function cancelDownload(modelId: string): void {
  const cancel = activeDownloads.get(modelId)
  if (cancel) { cancel(); activeDownloads.delete(modelId) }
}

export function deleteModel(filename: string): void {
  const fp = path.join(MODELS_DIR, filename)
  if (fs.existsSync(fp)) fs.unlinkSync(fp)
}

export function getModelsDir(): string {
  return MODELS_DIR
}

export interface SDStatus {
  installed: boolean
  condaAvailable: boolean
  checkpointPath: string | null
}

export interface SDResult {
  imagePaths: string[]
  error?: string
}

export function getStatus(): SDStatus {
  const installed = fs.existsSync(path.join(MANAGED_DIR, 'scripts', 'txt2img.py'))
  let condaAvailable = false
  try { execSync('conda --version', { stdio: 'ignore' }); condaAvailable = true } catch {}
  const cfg = getConfig()
  return { installed, condaAvailable, checkpointPath: cfg.checkpointPath }
}

export function getConfig(): { checkpointPath: string | null } {
  try {
    const raw = fs.readFileSync(CONFIG_PATH, 'utf-8')
    return JSON.parse(raw)
  } catch {
    return { checkpointPath: null }
  }
}

export function saveConfig(cfg: { checkpointPath: string }): void {
  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true })
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf-8')
}

export async function install(onLog: (m: string) => void): Promise<void> {
  fs.mkdirSync(path.join(os.homedir(), '.agentdesk', 'servers'), { recursive: true })
  const parentDir = path.join(os.homedir(), '.agentdesk', 'servers')

  if (!fs.existsSync(MANAGED_DIR)) {
    onLog('Cloning Stable Diffusion from GitHub...')
    await runCmd(parentDir, 'git clone https://github.com/CompVis/stable-diffusion.git stable-diffusion 2>&1', onLog, 300000)
  } else {
    onLog('Stable Diffusion already cloned.')
  }

  // Try conda first, fallback to pip
  let condaOk = false
  try { execSync('conda --version', { stdio: 'ignore' }); condaOk = true } catch {}

  if (condaOk) {
    onLog('Setting up conda environment (ldm)...')
    await runCmd(MANAGED_DIR, 'conda env create -f environment.yaml 2>&1 || conda env update -f environment.yaml 2>&1', onLog, 600000)
  } else {
    onLog('conda not found — installing deps into AgentDesk venv...')
    const pip = path.join(os.homedir(), '.agentdesk', 'venv', 'bin', 'pip')
    await runCmd(MANAGED_DIR, `"${pip}" install torch torchvision transformers diffusers omegaconf einops kornia invisible-watermark opencv-python pillow tqdm 2>&1 | tail -15`, onLog, 300000)
    await runCmd(MANAGED_DIR, `"${pip}" install -e . 2>&1 || true`, onLog, 60000)
  }
  onLog('✓ Stable Diffusion setup complete.')
}

export async function generate(params: {
  prompt: string
  width?: number
  height?: number
  steps?: number
  seed?: number
  scale?: number
  checkpointPath: string
  outDir: string
}, onLog: (m: string) => void): Promise<SDResult> {
  const { prompt, width = 512, height = 512, steps = 50, seed, scale = 7.5, checkpointPath, outDir } = params
  fs.mkdirSync(outDir, { recursive: true })

  // Choose python binary
  let python = 'python'
  let condaOk = false
  try { execSync('conda env list 2>&1 | grep ldm', { stdio: 'ignore' }); condaOk = true } catch {}
  if (condaOk) {
    python = 'conda run -n ldm python'
  } else {
    const venvPy = path.join(os.homedir(), '.agentdesk', 'venv', 'bin', 'python')
    if (fs.existsSync(venvPy)) python = `"${venvPy}"`
  }

  const seedFlag = seed !== undefined ? `--seed ${seed}` : ''
  const cmd = `${python} scripts/txt2img.py --prompt "${prompt.replace(/"/g, '\\"')}" --outdir "${outDir}" --W ${width} --H ${height} --ddim_steps ${steps} --scale ${scale} ${seedFlag} --ckpt "${checkpointPath}" --plms 2>&1`

  onLog(`Running: ${cmd.slice(0, 120)}...`)
  try {
    const output = await runCmdCapture(MANAGED_DIR, cmd, onLog, 600000)
    // Parse output image paths from stdout — SD prints "Your samples are ready and waiting for you here: \n<path>"
    const match = output.match(/Saving individual samples in (.+)/)
    const imagePaths: string[] = []
    if (match) {
      const samplesDir = match[1].trim()
      try {
        const files = fs.readdirSync(samplesDir).filter(f => f.endsWith('.png')).map(f => path.join(samplesDir, f))
        imagePaths.push(...files)
      } catch {}
    }
    if (imagePaths.length === 0) {
      // fallback: scan outDir for new pngs
      try {
        const files = fs.readdirSync(path.join(outDir, 'samples')).filter(f => f.endsWith('.png')).map(f => path.join(outDir, 'samples', f))
        imagePaths.push(...files.slice(-4))
      } catch {}
    }
    return { imagePaths }
  } catch (e) {
    return { imagePaths: [], error: e instanceof Error ? e.message : String(e) }
  }
}

function runCmd(cwd: string, cmd: string, onLog: (m: string) => void, timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const shell = process.env['SHELL'] || '/bin/bash'
    const child = spawn(shell, ['-c', cmd], { cwd })
    child.stdout?.on('data', (d: Buffer) => onLog(d.toString().trimEnd()))
    child.stderr?.on('data', (d: Buffer) => onLog(d.toString().trimEnd()))
    const t = setTimeout(() => { child.kill(); reject(new Error('Timed out')) }, timeoutMs)
    child.on('close', (code) => { clearTimeout(t); code === 0 ? resolve() : reject(new Error(`Exit ${code}`)) })
    child.on('error', (e) => { clearTimeout(t); reject(e) })
  })
}

async function runCmdCapture(cwd: string, cmd: string, onLog: (m: string) => void, timeoutMs: number): Promise<string> {
  let out = ''
  return new Promise((resolve, reject) => {
    const shell = process.env['SHELL'] || '/bin/bash'
    const child = spawn(shell, ['-c', cmd], { cwd })
    child.stdout?.on('data', (d: Buffer) => { const s = d.toString(); out += s; onLog(s.trimEnd()) })
    child.stderr?.on('data', (d: Buffer) => { const s = d.toString(); out += s; onLog(s.trimEnd()) })
    const t = setTimeout(() => { child.kill(); reject(new Error('Timed out')) }, timeoutMs)
    child.on('close', (code) => { clearTimeout(t); code === 0 ? resolve(out) : reject(new Error(`Exit ${code}\n${out}`)) })
    child.on('error', (e) => { clearTimeout(t); reject(e) })
  })
}
