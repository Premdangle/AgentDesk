# AgentDesk — Vector Database & RAG

## Overview

AgentDesk can connect to a vector database to enable **RAG (Retrieval-Augmented Generation)**. When RAG is active, the user's query is embedded, the database is searched for semantically similar chunks, and those chunks are injected as context before the AI processes the message.

## Supported Vector Databases

### Chroma (Local)
- **Default URL:** `http://localhost:8000`
- **Auth:** Optional Bearer token
- **API:** Chroma HTTP API v1
- **Setup:** `pip install chromadb && chroma run --path ./chroma-data`
- **Docs:** https://docs.trychroma.com/getting-started

### Qdrant (Local or Cloud)
- **Default URL:** `http://localhost:6333`
- **Auth:** Optional API key
- **API:** Qdrant REST API
- **Setup:** `docker run -p 6333:6333 qdrant/qdrant`
- **Docs:** https://qdrant.tech/documentation/quick-start/

### Pinecone (Cloud)
- **URL:** Index host URL (e.g. `https://my-index-abc123.svc.pinecone.io`)
- **Auth:** API key (required)
- **API:** Pinecone REST API
- **Setup:** Create index at https://app.pinecone.io
- **Docs:** https://docs.pinecone.io/guides/getting-started/quickstart

### Weaviate (Local or Cloud)
- **Default URL:** `http://localhost:8080`
- **Auth:** Optional Bearer token
- **API:** Weaviate REST + GraphQL
- **Setup:** `docker-compose` or Weaviate Cloud Services
- **Docs:** https://weaviate.io/developers/weaviate/quickstart

## Configuration

Go to **Settings → Vector DB** tab:

1. **Toggle ON** the vector database feature
2. **Select provider** (Chroma, Qdrant, Pinecone, or Weaviate)
3. **Set URL** (pre-filled with defaults for local providers)
4. **Set collection name** (default: `agentdesk`)
5. **Set Top-K** results (default: 5)
6. **Add API key** if required (encrypted, stored in workspace config)
7. **Test Connection** to verify
8. **Sync Workspace** to chunk, embed, and upsert all indexed files

## Embeddings

AgentDesk uses **OpenAI `text-embedding-3-small`** (1536 dimensions) for embeddings. This means:
- An **OpenAI API key** must be configured in Settings → API Keys
- Even if you use Claude or Gemini for chat, embeddings go through OpenAI

## Chunking Strategy

Files are split into chunks before embedding:

| Parameter | Value |
|---|---|
| Chunk size | ~512 tokens (~2048 characters) |
| Overlap | ~64 tokens (~256 characters) |
| Min chunk length | 20 characters |
| Split preference | Newline boundaries when possible |
| Max embedding input | 8192 characters (truncated) |
| Batch size | 32 texts per API call |

## Sync Process

When you click **Sync Workspace**:

1. Reads the workspace file index (`.agentdesk/index/files.json`)
2. For each indexed file with text content:
   - Deletes old chunks for that file path from the DB
   - Splits text into overlapping chunks
   - Embeds all chunks via OpenAI in batches of 32
   - Upserts chunks with metadata `{ relPath, chunkIndex, workspacePath }`
3. Shows per-file progress in the UI

## RAG Search Flow

When the **Database icon** toggle in ChatInput is ON:

1. User types a message
2. The query text is embedded via OpenAI
3. The vector DB is searched for top-K similar chunks
4. Results are injected into the prompt as:

```xml
<retrieved_context>
[1] src/auth.ts (score: 0.89)
The authentication middleware validates JWT tokens...

---

[2] README.md (score: 0.82)
## Authentication
This project uses JWT-based auth...
</retrieved_context>
```

5. Source file paths are appended to the assistant's response

## Metadata Schema

Each chunk stored in the vector DB has:

```json
{
  "id": "workspace/path/relPath/chunkIndex",
  "content": "The actual text chunk...",
  "embedding": [0.012, -0.034, ...],
  "metadata": {
    "relPath": "src/auth.ts",
    "chunkIndex": 3,
    "workspacePath": "/Users/me/project"
  }
}
```

## Top-K Guidance

| Value | Use case |
|---|---|
| 3–5 | Most cases — focused, low token cost |
| 8–10 | Complex questions spanning many files |
| 1–2 | Precise, single-source answers |
| 15+ | Large codebase, broad questions (watch for token limits) |
