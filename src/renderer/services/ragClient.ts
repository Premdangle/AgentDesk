/**
 * HTTP client for the Python RAG backend.
 * Wraps all /api/v1 endpoints.
 */

import type { SearchResult } from './vectordb/types'

class RagClient {
  private baseUrl: string | null = null

  setBaseUrl(url: string | null) {
    this.baseUrl = url
  }

  get isConnected(): boolean {
    return this.baseUrl !== null
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    if (!this.baseUrl) throw new Error('RAG backend not connected')
    const resp = await fetch(`${this.baseUrl}/api/v1${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(60_000),
    })
    if (!resp.ok) {
      const text = await resp.text()
      throw new Error(`RAG API ${resp.status}: ${text}`)
    }
    return resp.json() as Promise<T>
  }

  // ── Health ──────────────────────────────────────────────────────────

  async health() {
    return this.request<{ status: string; connections: number; uptime_s: number; embedding_provider: string }>('GET', '/health')
  }

  // ── Connections ─────────────────────────────────────────────────────

  async listConnections() {
    return this.request<Array<{ id: string; name: string; provider: string; url: string; collection: string; enabled: boolean; status: string; chunk_count: number }>>('GET', '/connections')
  }

  async addConnection(config: { name: string; provider: string; url?: string; collection?: string; api_key?: string; enabled?: boolean }) {
    return this.request<{ id: string; name: string; provider: string; status: string }>('POST', '/connections', config)
  }

  async removeConnection(id: string) {
    return this.request<void>('DELETE', `/connections/${id}`)
  }

  async testConnection(id: string) {
    return this.request<{ ok: boolean; error?: string }>('POST', `/connections/${id}/test`)
  }

  // ── Search ──────────────────────────────────────────────────────────

  async search(query: string, workspacePath: string, options?: { top_k?: number; semantic_weight?: number; keyword_weight?: number; connection_ids?: string[] }): Promise<SearchResult[]> {
    const resp = await this.request<{ results: Array<{ id: string; content: string; score: number; metadata: Record<string, unknown> }> }>('POST', '/search', {
      query,
      workspace_path: workspacePath,
      top_k: options?.top_k ?? 10,
      semantic_weight: options?.semantic_weight ?? 0.7,
      keyword_weight: options?.keyword_weight ?? 0.3,
      connection_ids: options?.connection_ids ?? null,
    })

    // Convert to existing SearchResult shape for resolveRag() compatibility
    return resp.results.map((r) => ({
      id: r.id,
      content: r.content,
      score: r.score,
      metadata: {
        relPath: (r.metadata.relPath ?? '') as string,
        chunkIndex: (r.metadata.chunkIndex ?? 0) as number,
        workspacePath: (r.metadata.workspacePath ?? workspacePath) as string,
      },
    }))
  }

  // ── Indexing ─────────────────────────────────────────────────────────

  async syncWorkspace(workspacePath: string) {
    return this.request<{ processed: number; skipped: number; deleted: number; total_chunks: number }>('POST', '/index/sync', { workspace_path: workspacePath })
  }

  async notifyFileChanged(workspacePath: string, relPath: string, event: string) {
    return this.request<void>('POST', '/index/file-changed', { workspace_path: workspacePath, rel_path: relPath, event })
  }

  async getIndexStatus(workspacePath: string) {
    return this.request<{ total_files: number; total_chunks: number; embedding_provider: string; embedding_model: string }>('GET', `/index/status`)
  }

  // ── Embeddings ──────────────────────────────────────────────────────

  async listEmbeddingProviders() {
    return this.request<Array<{ name: string; model: string; dimensions: number; requires_api_key: boolean }>>('GET', '/embeddings/providers')
  }

  async configureEmbeddings(provider: string, apiKey?: string) {
    return this.request<{ status: string; provider: string; model: string; dimensions: number; reindex_required: boolean }>('POST', '/embeddings/configure', { provider, api_key: apiKey ?? '' })
  }

  // ── Training ──────────────────────────────────────────────────────────

  async ingestTrainingPair(workspacePath: string, agentName: string, systemPrompt: string, userMessage: string, assistantMessage: string) {
    return this.request<{ chunks_written: number; connections_written: number; embedding_ms: number }>('POST', '/training/ingest', {
      workspace_path: workspacePath,
      agent_name: agentName,
      system_prompt: systemPrompt,
      user_message: userMessage,
      assistant_message: assistantMessage,
    })
  }
  // ── File Context ──────────────────────────────────────────────────────────

  async buildFileContext(file: File): Promise<{
    name: string; ext: string; size_bytes: number; content_type: string;
    summary: string; context_block: string; truncated: boolean
  } | null> {
    if (!this.baseUrl) return null
    try {
      const form = new FormData()
      form.append('file', file)
      const resp = await fetch(`${this.baseUrl}/api/v1/file/context`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(30_000),
      })
      if (!resp.ok) return null
      return resp.json()
    } catch {
      return null
    }
  }

  // ── Compression ───────────────────────────────────────────────────────────

  async compressFile(filepath: string): Promise<{ success: boolean; message: string; savingsPct: number }> {
    try {
      const data = await this.request<{ success: boolean; message: string; savings_pct: number }>(
        'POST', '/compress/file', { filepath }
      )
      return { success: data.success, message: data.message, savingsPct: data.savings_pct }
    } catch (err) {
      return { success: false, message: err instanceof Error ? err.message : String(err), savingsPct: 0 }
    }
  }

  // ── Context optimization ───────────────────────────────────────────────

  async optimizeContext(
    query: string,
    workspacePath: string,
    agentName: string,
    chunks: Array<{ text: string; source: string; sourceType: string }>,
    tokenBudget = 4000,
  ): Promise<Array<{ text: string; source: string; sourceType: string; score: number; tokens: number }>> {
    if (!this.baseUrl) return []
    try {
      const data = await Promise.race([
        this.request<{
          selected: Array<{ text: string; source: string; source_type: string; score: number; tokens: number }>
        }>('POST', '/context/optimize', {
          query,
          workspace_path: workspacePath,
          agent_name: agentName,
          token_budget: tokenBudget,
          chunks: chunks.map((c) => ({ text: c.text, source: c.source, source_type: c.sourceType })),
          include_workspace: true,
          top_k_workspace: 8,
          relevance_threshold: 0.10,
        }),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 8_000)),
      ])
      return (data.selected ?? []).map((s) => ({
        text: s.text,
        source: s.source,
        sourceType: s.source_type,
        score: s.score,
        tokens: s.tokens,
      }))
    } catch {
      return []
    }
  }
}

export const ragClient = new RagClient()
