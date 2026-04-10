import {
  File,
  FileCode,
  FileCode2,
  FileJson,
  FileText,
  FileImage,
  FileVideo,
  FileAudio,
  FileArchive,
  FileSpreadsheet,
  FileTerminal,
  FileType,
  FileCog,
  Braces,
  Globe,
  Database,
  Package,
  GitBranch,
  Lock,
  Settings,
} from 'lucide-react'
import { cn } from './utils'

type IconComponent = typeof File

interface FileIconDef {
  icon: IconComponent
  color: string
}

// Extension → icon + color
const EXT_MAP: Record<string, FileIconDef> = {
  // TypeScript / JavaScript
  ts:    { icon: FileCode, color: 'text-blue-500' },
  tsx:   { icon: FileCode, color: 'text-blue-400' },
  js:    { icon: FileCode, color: 'text-yellow-500' },
  jsx:   { icon: FileCode, color: 'text-yellow-400' },
  mjs:   { icon: FileCode, color: 'text-yellow-500' },
  cjs:   { icon: FileCode, color: 'text-yellow-500' },

  // Web
  html:  { icon: Globe, color: 'text-orange-500' },
  htm:   { icon: Globe, color: 'text-orange-500' },
  css:   { icon: FileCode2, color: 'text-purple-500' },
  scss:  { icon: FileCode2, color: 'text-pink-500' },
  less:  { icon: FileCode2, color: 'text-indigo-400' },
  svg:   { icon: FileImage, color: 'text-orange-400' },

  // Data / Config
  json:  { icon: FileJson, color: 'text-yellow-600' },
  yaml:  { icon: FileCog, color: 'text-red-400' },
  yml:   { icon: FileCog, color: 'text-red-400' },
  toml:  { icon: FileCog, color: 'text-gray-500' },
  xml:   { icon: FileCode2, color: 'text-orange-400' },
  csv:   { icon: FileSpreadsheet, color: 'text-green-600' },
  env:   { icon: Lock, color: 'text-yellow-600' },

  // Markdown / Text
  md:    { icon: FileText, color: 'text-blue-300' },
  mdx:   { icon: FileText, color: 'text-blue-300' },
  txt:   { icon: FileText, color: 'text-gray-400' },
  log:   { icon: FileText, color: 'text-gray-500' },
  rst:   { icon: FileText, color: 'text-gray-400' },

  // Python
  py:    { icon: FileCode, color: 'text-green-500' },
  pyi:   { icon: FileCode, color: 'text-green-400' },
  ipynb: { icon: FileCode, color: 'text-orange-500' },

  // Go
  go:    { icon: FileCode, color: 'text-cyan-500' },
  mod:   { icon: FileCog, color: 'text-cyan-400' },
  sum:   { icon: FileCog, color: 'text-cyan-400' },

  // Rust
  rs:    { icon: FileCode, color: 'text-orange-600' },

  // Java / Kotlin
  java:  { icon: FileCode, color: 'text-red-500' },
  kt:    { icon: FileCode, color: 'text-violet-500' },
  kts:   { icon: FileCode, color: 'text-violet-500' },
  gradle:{ icon: FileCog, color: 'text-green-500' },

  // C / C++
  c:     { icon: FileCode, color: 'text-blue-600' },
  h:     { icon: FileCode, color: 'text-blue-500' },
  cpp:   { icon: FileCode, color: 'text-blue-700' },
  hpp:   { icon: FileCode, color: 'text-blue-600' },

  // Ruby
  rb:    { icon: FileCode, color: 'text-red-600' },
  erb:   { icon: FileCode, color: 'text-red-500' },

  // PHP
  php:   { icon: FileCode, color: 'text-indigo-500' },

  // Shell
  sh:    { icon: FileTerminal, color: 'text-green-400' },
  bash:  { icon: FileTerminal, color: 'text-green-400' },
  zsh:   { icon: FileTerminal, color: 'text-green-400' },
  fish:  { icon: FileTerminal, color: 'text-green-400' },
  bat:   { icon: FileTerminal, color: 'text-gray-400' },
  ps1:   { icon: FileTerminal, color: 'text-blue-500' },

  // SQL / Database
  sql:   { icon: Database, color: 'text-blue-400' },
  sqlite:{ icon: Database, color: 'text-blue-400' },
  db:    { icon: Database, color: 'text-blue-400' },

  // Docker / DevOps
  dockerfile: { icon: FileCode2, color: 'text-blue-500' },

  // Images
  png:   { icon: FileImage, color: 'text-green-500' },
  jpg:   { icon: FileImage, color: 'text-green-500' },
  jpeg:  { icon: FileImage, color: 'text-green-500' },
  gif:   { icon: FileImage, color: 'text-green-500' },
  webp:  { icon: FileImage, color: 'text-green-500' },
  bmp:   { icon: FileImage, color: 'text-green-500' },
  ico:   { icon: FileImage, color: 'text-green-400' },

  // Video
  mp4:   { icon: FileVideo, color: 'text-purple-500' },
  mov:   { icon: FileVideo, color: 'text-purple-500' },
  avi:   { icon: FileVideo, color: 'text-purple-500' },
  mkv:   { icon: FileVideo, color: 'text-purple-500' },
  webm:  { icon: FileVideo, color: 'text-purple-500' },

  // Audio
  mp3:   { icon: FileAudio, color: 'text-pink-500' },
  wav:   { icon: FileAudio, color: 'text-pink-500' },
  ogg:   { icon: FileAudio, color: 'text-pink-500' },
  flac:  { icon: FileAudio, color: 'text-pink-500' },

  // Archives
  zip:   { icon: FileArchive, color: 'text-yellow-500' },
  tar:   { icon: FileArchive, color: 'text-yellow-500' },
  gz:    { icon: FileArchive, color: 'text-yellow-500' },
  rar:   { icon: FileArchive, color: 'text-yellow-500' },
  '7z':  { icon: FileArchive, color: 'text-yellow-500' },

  // PDF
  pdf:   { icon: FileType, color: 'text-red-500' },

  // Font
  woff:  { icon: FileType, color: 'text-gray-400' },
  woff2: { icon: FileType, color: 'text-gray-400' },
  ttf:   { icon: FileType, color: 'text-gray-400' },
  otf:   { icon: FileType, color: 'text-gray-400' },

  // Lock files / package managers
  lock:  { icon: Lock, color: 'text-gray-500' },
}

// Special filenames (exact match)
const NAME_MAP: Record<string, FileIconDef> = {
  'package.json':      { icon: Package, color: 'text-green-500' },
  'package-lock.json': { icon: Lock, color: 'text-gray-500' },
  'yarn.lock':         { icon: Lock, color: 'text-blue-400' },
  'pnpm-lock.yaml':   { icon: Lock, color: 'text-orange-400' },
  'tsconfig.json':     { icon: Settings, color: 'text-blue-500' },
  'vite.config.ts':    { icon: Settings, color: 'text-purple-500' },
  '.gitignore':        { icon: GitBranch, color: 'text-orange-400' },
  '.gitattributes':    { icon: GitBranch, color: 'text-orange-400' },
  'Dockerfile':        { icon: FileCode2, color: 'text-blue-500' },
  'docker-compose.yml':{ icon: FileCode2, color: 'text-blue-500' },
  'docker-compose.yaml':{ icon: FileCode2, color: 'text-blue-500' },
  'Makefile':          { icon: FileTerminal, color: 'text-orange-500' },
  'README.md':         { icon: FileText, color: 'text-blue-400' },
  'LICENSE':           { icon: FileText, color: 'text-gray-400' },
  'LICENSE.md':        { icon: FileText, color: 'text-gray-400' },
  '.env':              { icon: Lock, color: 'text-yellow-600' },
  '.env.local':        { icon: Lock, color: 'text-yellow-600' },
  '.env.production':   { icon: Lock, color: 'text-yellow-600' },
  '.eslintrc.json':    { icon: Settings, color: 'text-purple-400' },
  '.prettierrc':       { icon: Settings, color: 'text-pink-400' },
  'tailwind.config.ts':{ icon: Settings, color: 'text-cyan-500' },
  'tailwind.config.js':{ icon: Settings, color: 'text-cyan-500' },
}

const DEFAULT_ICON: FileIconDef = { icon: File, color: 'text-[var(--color-muted-foreground)]' }

export function getFileIcon(name: string, className = 'w-3.5 h-3.5') {
  const lowerName = name.toLowerCase()

  // Check exact filename first
  const byName = NAME_MAP[name] || NAME_MAP[lowerName]
  if (byName) {
    const Icon = byName.icon
    return <Icon className={cn(className, byName.color, 'shrink-0')} />
  }

  // Check extension
  const ext = lowerName.split('.').pop() ?? ''
  const byExt = EXT_MAP[ext]
  if (byExt) {
    const Icon = byExt.icon
    return <Icon className={cn(className, byExt.color, 'shrink-0')} />
  }

  // Default
  const Icon = DEFAULT_ICON.icon
  return <Icon className={cn(className, DEFAULT_ICON.color, 'shrink-0')} />
}
