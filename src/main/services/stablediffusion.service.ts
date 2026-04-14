import { spawn, execSync } from 'child_process'
import * as fs from 'fs'
import * as path from 'path'
import * as os from 'os'

const MANAGED_DIR = path.join(os.homedir(), '.agentdesk', 'servers', 'stable-diffusion')
const CONFIG_PATH = path.join(os.homedir(), '.agentdesk', 'sd-config.json')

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
