import { useState, useEffect, useRef } from 'react'
import { BookOpen, Play, Square, Download, RefreshCw, CheckCircle, AlertCircle, Copy, ChevronDown, ChevronUp, Loader2, X, Search, Zap, FileText, HelpCircle } from 'lucide-react'
import { Button } from '../ui/button'
import { useSkillSeekersStore } from '../../stores/skillSeekersStore'
import { useTour } from '../../hooks/useTour'

type Tab = 'create' | 'configs' | 'workflows' | 'status' | 'logs'

const SOURCE_TYPES = [
  { value: '', label: 'Auto-detect' },
  { value: 'web',        label: 'Documentation Website' },
  { value: 'github',     label: 'GitHub Repository' },
  { value: 'pdf',        label: 'PDF File' },
  { value: 'video',      label: 'Video (YouTube / local)' },
  { value: 'jupyter',    label: 'Jupyter Notebook' },
  { value: 'local',      label: 'Local Codebase' },
  { value: 'git',        label: 'Git Repository' },
  { value: 'openapi',    label: 'OpenAPI / Swagger Spec' },
  { value: 'notion',     label: 'Notion Page' },
  { value: 'confluence', label: 'Confluence Wiki' },
  { value: 'word',       label: 'Word Document (.docx)' },
  { value: 'epub',       label: 'EPUB E-book' },
  { value: 'asciidoc',   label: 'AsciiDoc' },
  { value: 'pptx',       label: 'PowerPoint (.pptx)' },
  { value: 'html',       label: 'Local HTML File' },
  { value: 'rss',        label: 'RSS / Atom Feed' },
  { value: 'manpage',    label: 'Man Page' },
  { value: 'chat',       label: 'Slack / Discord Export' },
  { value: 'config',     label: 'Config File (multi-source)' },
]

const TARGETS = [
  { value: 'claude',      label: 'Claude AI' },
  { value: 'gemini',      label: 'Google Gemini' },
  { value: 'openai',      label: 'OpenAI / Custom GPT' },
  { value: 'opencode',    label: 'OpenCode' },
  { value: 'langchain',   label: 'LangChain' },
  { value: 'llama-index', label: 'LlamaIndex' },
  { value: 'haystack',    label: 'Haystack' },
  { value: 'chroma',      label: 'ChromaDB' },
  { value: 'weaviate',    label: 'Weaviate' },
  { value: 'qdrant',      label: 'Qdrant' },
  { value: 'faiss',       label: 'FAISS' },
  { value: 'pinecone',    label: 'Pinecone' },
  { value: 'markdown',    label: 'Markdown' },
  { value: 'minimax',     label: 'MiniMax' },
  { value: 'kimi',        label: 'Kimi (Moonshot AI)' },
  { value: 'deepseek',    label: 'DeepSeek' },
  { value: 'qwen',        label: 'Qwen (Alibaba)' },
  { value: 'openrouter',  label: 'OpenRouter' },
  { value: 'together',    label: 'Together AI' },
  { value: 'fireworks',   label: 'Fireworks AI' },
]

// 68 workflow names derived from the repo
const WORKFLOW_NAMES = [
  'accessibility-a11y', 'advanced-patterns', 'ai-assistant-internals',
  'api-documentation', 'api-gateway', 'aws-services', 'background-jobs',
  'build-tools', 'caching-strategies', 'ci-cd-pipeline', 'cli-tools',
  'cloud-native', 'component-library', 'configuration-management',
  'containerization', 'database-schema', 'design-system', 'devops-deployment',
  'distributed-systems', 'event-driven', 'forms-validation', 'game-development',
  'graphql-api', 'i18n-localization', 'kubernetes-deployment', 'logging-observability',
  'message-queuing', 'microservices-patterns', 'mlops-pipeline', 'mobile-development',
  'monorepo-management', 'observability-stack', 'payment-integration',
  'performance-optimization', 'plugin-system', 'realtime-updates',
  'security-focus', 'serverless-architecture', 'service-mesh', 'state-management',
  'static-site', 'storage-solutions', 'streaming-data', 'task-scheduling',
  'testing-focus', 'type-system', 'unity-game-dev', 'vector-databases',
  'video-tutorial', 'web-scraping', 'websocket-server', 'workflow-automation',
  'default', 'minimal',
]

function StatusDot({ active }: { active: boolean }) {
  return (
    <span className={`inline-block w-2 h-2 rounded-full shrink-0 ${active ? 'bg-green-500' : 'bg-zinc-500'}`} />
  )
}

function LogPane({ lines, className = '' }: { lines: string[]; className?: string }) {
  const bottomRef = useRef<HTMLDivElement>(null)
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [lines])
  return (
    <div className={`bg-black/30 rounded-lg p-3 font-mono text-[11px] overflow-y-auto ${className}`}>
      {lines.length === 0 ? (
        <p className="text-zinc-500 italic">No output yet.</p>
      ) : lines.map((l, i) => (
        <div key={i} className={
          /error/i.test(l) ? 'text-red-400' :
          /warn/i.test(l)  ? 'text-amber-400' :
          'text-zinc-300'
        }>{l}</div>
      ))}
      <div ref={bottomRef} />
    </div>
  )
}

export function SkillSeekersPanel() {
  const store = useSkillSeekersStore()
  const { runFeatureTour } = useTour()
  const [tab, setTab]                   = useState<Tab>('status')
  const [source, setSource]             = useState('')
  const [sourceType, setSourceType]     = useState('')
  const [target, setTarget]             = useState('claude')
  const [outputDir, setOutputDir]       = useState('')
  const [configPreset, setConfigPreset] = useState('')
  const [configSearch, setConfigSearch] = useState('')
  const [createResult, setCreateResult] = useState<{ ok: boolean; outputPath?: string; error?: string } | null>(null)
  const [showCreateLog, setShowCreateLog] = useState(false)
  const [wfTarget, setWfTarget]         = useState('claude')
  const [copied, setCopied]             = useState(false)

  useEffect(() => {
    store.loadStatus()
  }, [])

  useEffect(() => {
    if (tab === 'configs' && store.running && store.configs.length === 0) {
      store.loadConfigs()
    }
  }, [tab, store.running])

  async function handleCreate() {
    if (!source.trim()) return
    setCreateResult(null)
    setShowCreateLog(true)
    const result = await store.create({
      source: source.trim(),
      target,
      sourceType: sourceType || undefined,
      outputDir:  outputDir.trim() || undefined,
      configName: configPreset || undefined,
    })
    setCreateResult(result)
  }

  async function handleRunWorkflow(name: string) {
    setTab('create')
    setSource(name)
    setSourceType('config')
    setTarget(wfTarget)
    setConfigPreset(name)
  }

  function copyMcpConfig() {
    const cfg = JSON.stringify({
      mcpServers: {
        'skill-seekers': {
          command: 'python',
          args: ['-m', 'skill_seekers.mcp.server_fastmcp'],
          env: { MCP_PORT: '8767', MCP_TRANSPORT: 'http' },
        },
      },
    }, null, 2)
    navigator.clipboard.writeText(cfg)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const filteredConfigs = store.configs.filter((c) =>
    !configSearch || c.name.toLowerCase().includes(configSearch.toLowerCase()) ||
    (c.description || '').toLowerCase().includes(configSearch.toLowerCase())
  )

  const tabs: { id: Tab; label: string }[] = [
    { id: 'status',    label: 'Status' },
    { id: 'create',    label: 'Create' },
    { id: 'configs',   label: 'Configs' },
    { id: 'workflows', label: 'Workflows' },
    { id: 'logs',      label: 'Logs' },
  ]

  return (
    <div className="flex flex-col h-full bg-(--color-background) text-(--color-foreground)" data-tour="skillseekers-header">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3 border-b border-(--color-border) shrink-0">
        <BookOpen className="w-5 h-5 text-(--color-primary)" />
        <div>
          <h2 className="text-sm font-semibold">Skill Seekers</h2>
          <p className="text-[11px] text-muted-foreground">Universal AI data preprocessing · 19 sources · 18 targets</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {store.version && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-(--color-muted)/50 text-muted-foreground">v{store.version}</span>
          )}
          {store.updateAvailable && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30">
              {store.commitsBehind} commits behind
            </span>
          )}
          <button onClick={() => runFeatureTour('skillseekers')} title="Guide" className="p-1 rounded hover:bg-(--color-muted) text-muted-foreground">
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-(--color-border) shrink-0 px-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3 py-2 text-xs font-medium transition-colors ${
              tab === t.id
                ? 'text-(--color-primary) border-b-2 border-(--color-primary)'
                : 'text-muted-foreground hover:text-(--color-foreground)'
            }`}
          >
            {t.label}
            {t.id === 'logs' && store.logs.length > 0 && (
              <span className="ml-1 text-[10px] bg-(--color-muted) px-1 rounded">{store.logs.length}</span>
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">

        {/* ── STATUS TAB ── */}
        {tab === 'status' && (
          <div className="space-y-4 max-w-lg">
            {/* Server status */}
            <div className="rounded-lg border border-(--color-border) p-4 space-y-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Servers</p>
              <div className="flex items-center gap-2 text-sm">
                <StatusDot active={store.running} />
                <span>MCP Server</span>
                <span className="ml-auto text-xs text-muted-foreground">port {store.mcpPort}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <StatusDot active={store.running} />
                <span>Config API</span>
                <span className="ml-auto text-xs text-muted-foreground">port {store.configPort}</span>
              </div>
            </div>

            {/* Controls */}
            {store.installed ? (
              <div className="flex gap-2" data-tour="skillseekers-start">
                {store.running ? (
                  <Button size="sm" variant="outline" onClick={store.stop} className="gap-2">
                    <Square className="w-3.5 h-3.5" /> Stop
                  </Button>
                ) : (
                  <Button size="sm" onClick={store.start} disabled={store.starting} className="gap-2">
                    {store.starting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    Start
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={store.loadStatus} className="gap-2">
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </Button>
              </div>
            ) : (
              <div className="rounded-lg border border-(--color-border) p-4 space-y-3">
                <p className="text-sm font-medium">Install Skill Seekers</p>
                <p className="text-xs text-muted-foreground">Requires Python 3.10+. Install with: <code className="bg-(--color-muted) px-1 rounded">brew install python@3.11</code></p>
                <Button size="sm" onClick={store.install} disabled={store.installing} className="gap-2">
                  {store.installing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  {store.installing ? 'Installing...' : 'Install'}
                </Button>
                {store.installing && <LogPane lines={store.logs} className="h-40" />}
              </div>
            )}

            {/* Updates */}
            {store.installed && (
              <div className="rounded-lg border border-(--color-border) p-4 space-y-3" data-tour="skillseekers-update">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Updates</p>
                {store.updateAvailable ? (
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-400" />
                    <span className="text-sm text-amber-400">{store.commitsBehind} new commits available</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4 text-green-500" />
                    <span className="text-sm text-green-500">Up to date</span>
                  </div>
                )}
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={store.checkForUpdates} className="gap-2">
                    <RefreshCw className="w-3 h-3" /> Check for Updates
                  </Button>
                  {store.updateAvailable && (
                    <Button size="sm" onClick={store.update} disabled={store.updating} className="gap-2">
                      {store.updating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                      Update Now
                    </Button>
                  )}
                </div>
                {store.updating && <LogPane lines={store.updateLogs} className="h-40" />}
              </div>
            )}

            {/* MCP config snippet */}
            {store.running && (
              <div className="rounded-lg border border-(--color-border) p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">MCP Config Snippet</p>
                  <Button size="sm" variant="ghost" onClick={copyMcpConfig} className="gap-1 text-xs h-6 px-2">
                    <Copy className="w-3 h-3" /> {copied ? 'Copied!' : 'Copy'}
                  </Button>
                </div>
                <pre className="text-[10px] bg-black/30 rounded p-2 overflow-x-auto text-zinc-300">
{`{
  "mcpServers": {
    "skill-seekers": {
      "command": "python",
      "args": ["-m", "skill_seekers.mcp.server_fastmcp"],
      "env": { "MCP_PORT": "8767", "MCP_TRANSPORT": "http" }
    }
  }
}`}
                </pre>
              </div>
            )}
          </div>
        )}

        {/* ── CREATE TAB ── */}
        {tab === 'create' && (
          <div className="space-y-4 max-w-lg">
            {!store.running && (
              <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs text-amber-400">
                Start the servers first (Status tab) to use the Create feature.
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Source URL or Path *</label>
                <input
                  className="w-full bg-(--color-muted)/30 border border-(--color-border) rounded px-3 py-2 text-sm focus:outline-none focus:border-(--color-primary)"
                  placeholder="https://docs.example.com or /path/to/project"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Source Type</label>
                  <select
                    className="w-full bg-(--color-muted)/30 border border-(--color-border) rounded px-3 py-2 text-sm focus:outline-none"
                    value={sourceType}
                    onChange={(e) => setSourceType(e.target.value)}
                  >
                    {SOURCE_TYPES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Target Platform *</label>
                  <select
                    className="w-full bg-(--color-muted)/30 border border-(--color-border) rounded px-3 py-2 text-sm focus:outline-none"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                  >
                    {TARGETS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Output Directory (optional)</label>
                <input
                  className="w-full bg-(--color-muted)/30 border border-(--color-border) rounded px-3 py-2 text-sm focus:outline-none focus:border-(--color-primary)"
                  placeholder="Leave blank for default output folder"
                  value={outputDir}
                  onChange={(e) => setOutputDir(e.target.value)}
                />
              </div>

              {store.configs.length > 0 && (
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Config Preset (optional)</label>
                  <select
                    className="w-full bg-(--color-muted)/30 border border-(--color-border) rounded px-3 py-2 text-sm focus:outline-none"
                    value={configPreset}
                    onChange={(e) => setConfigPreset(e.target.value)}
                  >
                    <option value="">None</option>
                    {store.configs.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                  </select>
                </div>
              )}

              <Button
                onClick={handleCreate}
                disabled={!source.trim() || store.creating}
                className="w-full gap-2"
              >
                {store.creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                {store.creating ? 'Creating...' : 'Create Skill'}
              </Button>
            </div>

            {/* Result */}
            {createResult && (
              <div className={`rounded-lg border px-3 py-2 text-sm flex items-center gap-2 ${createResult.ok ? 'border-green-500/30 bg-green-500/10 text-green-400' : 'border-red-500/30 bg-red-500/10 text-red-400'}`}>
                {createResult.ok ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                <span className="truncate">{createResult.ok ? (createResult.outputPath || 'Created successfully!') : createResult.error}</span>
                {createResult.ok && createResult.outputPath && (
                  <Button size="sm" variant="ghost" className="ml-auto shrink-0 h-6 px-2 text-xs gap-1"
                    onClick={() => navigator.clipboard.writeText(createResult.outputPath!)}>
                    <Copy className="w-3 h-3" />
                  </Button>
                )}
              </div>
            )}

            {/* Log */}
            {showCreateLog && (
              <div>
                <button className="flex items-center gap-1 text-xs text-muted-foreground mb-1 hover:text-(--color-foreground)" onClick={() => setShowCreateLog((v) => !v)}>
                  {showCreateLog ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  Output log ({store.createLogs.length} lines)
                </button>
                <LogPane lines={store.createLogs} className="h-48" />
              </div>
            )}
          </div>
        )}

        {/* ── CONFIGS TAB ── */}
        {tab === 'configs' && (
          <div className="space-y-3">
            {!store.running ? (
              <p className="text-sm text-muted-foreground">Start the servers to load config presets.</p>
            ) : (
              <>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <input
                    className="w-full pl-8 bg-(--color-muted)/30 border border-(--color-border) rounded px-3 py-2 text-sm focus:outline-none"
                    placeholder="Search presets..."
                    value={configSearch}
                    onChange={(e) => setConfigSearch(e.target.value)}
                  />
                </div>

                {store.configsLoading ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading presets...
                  </div>
                ) : filteredConfigs.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-4">No presets found.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {filteredConfigs.map((c) => (
                      <div key={c.name} className="rounded-lg border border-(--color-border) p-3 space-y-2 hover:border-(--color-primary)/50 transition-colors">
                        <p className="text-sm font-medium truncate">{c.name}</p>
                        {c.description && <p className="text-xs text-muted-foreground line-clamp-2">{c.description}</p>}
                        <div className="flex flex-wrap gap-1">
                          {c.category && <span className="text-[10px] px-1.5 py-0.5 rounded bg-(--color-muted) text-muted-foreground">{c.category}</span>}
                          {(c.tags || []).slice(0, 2).map((t) => <span key={t} className="text-[10px] px-1.5 py-0.5 rounded bg-(--color-primary)/10 text-(--color-primary)">{t}</span>)}
                        </div>
                        <Button size="sm" variant="outline" className="w-full text-xs h-7"
                          onClick={() => { setTab('create'); setConfigPreset(c.name) }}>
                          Use Preset
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ── WORKFLOWS TAB ── */}
        {tab === 'workflows' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 mb-2">
              <p className="text-xs text-muted-foreground">{WORKFLOW_NAMES.length} workflow presets available</p>
              <div className="ml-auto flex items-center gap-2">
                <label className="text-xs text-muted-foreground">Target:</label>
                <select
                  className="bg-(--color-muted)/30 border border-(--color-border) rounded px-2 py-1 text-xs focus:outline-none"
                  value={wfTarget}
                  onChange={(e) => setWfTarget(e.target.value)}
                >
                  {TARGETS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-1">
              {WORKFLOW_NAMES.map((name) => (
                <div key={name} className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-(--color-muted)/30 transition-colors">
                  <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span className="text-sm flex-1">{name}</span>
                  <Button size="sm" variant="outline" className="text-xs h-7 shrink-0"
                    onClick={() => handleRunWorkflow(name)}
                    disabled={!store.running}>
                    Run
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── LOGS TAB ── */}
        {tab === 'logs' && (
          <div className="space-y-3" data-tour="skillseekers-logs">
            <div className="flex items-center gap-2">
              <p className="text-xs text-muted-foreground">{store.logs.length} lines</p>
              <Button size="sm" variant="ghost" className="ml-auto gap-1 text-xs" onClick={store.clearLogs}>
                <X className="w-3 h-3" /> Clear
              </Button>
            </div>
            <LogPane lines={store.logs} className="h-[calc(100vh-220px)] min-h-64" />
          </div>
        )}

      </div>
    </div>
  )
}
