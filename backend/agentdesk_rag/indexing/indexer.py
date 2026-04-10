"""Incremental workspace indexer — reads files, chunks, embeds, upserts."""

from __future__ import annotations
import json
import os
from pathlib import Path

from ..config import AppConfig
from ..connections.base import DocumentChunk
from ..connections.manager import ConnectionManager
from ..embeddings.base import EmbeddingProvider
from ..search.chunker import chunk_text
from ..search.bm25 import BM25Index


# File extensions we index
TEXT_EXTENSIONS = {
    ".ts", ".tsx", ".js", ".jsx", ".py", ".go", ".rs", ".java", ".c", ".cpp", ".h",
    ".md", ".txt", ".csv", ".json", ".html", ".css", ".sh", ".yaml", ".yml",
    ".toml", ".xml", ".sql", ".rb", ".php", ".swift", ".kt", ".scala",
    ".env.example", ".gitignore", ".dockerfile",
}

IGNORED_DIRS = {".agentdesk", "node_modules", ".git", "dist", "build", "__pycache__", ".venv", "venv"}
MAX_FILE_SIZE = 500_000  # 500KB


class Indexer:
    def __init__(self, config: AppConfig, manager: ConnectionManager, embedding_provider: EmbeddingProvider, bm25: BM25Index):
        self._config = config
        self._manager = manager
        self._provider = embedding_provider
        self._bm25 = bm25
        self._file_meta: dict[str, dict] = {}  # relPath -> {modified_at, model}
        self._load_meta()

    def _meta_file(self) -> Path:
        return Path(self._config.rag_dir) / "file_meta.json"

    def _load_meta(self) -> None:
        fp = self._meta_file()
        if fp.exists():
            try:
                self._file_meta = json.loads(fp.read_text())
            except Exception:
                self._file_meta = {}

    def _save_meta(self) -> None:
        fp = self._meta_file()
        fp.parent.mkdir(parents=True, exist_ok=True)
        fp.write_text(json.dumps(self._file_meta, separators=(",", ":")))

    def _walk_files(self) -> list[dict]:
        """Walk workspace and return indexable files."""
        workspace = Path(self._config.workspace_path)
        files: list[dict] = []
        for root, dirs, filenames in os.walk(workspace):
            # Prune ignored directories
            dirs[:] = [d for d in dirs if d not in IGNORED_DIRS and not d.startswith(".")]
            for fname in filenames:
                fpath = Path(root) / fname
                ext = fpath.suffix.lower()
                if ext not in TEXT_EXTENSIONS:
                    continue
                rel_path = str(fpath.relative_to(workspace))
                try:
                    stat = fpath.stat()
                    if stat.st_size > MAX_FILE_SIZE:
                        continue
                    files.append({
                        "rel_path": rel_path,
                        "abs_path": str(fpath),
                        "modified_at": stat.st_mtime,
                        "size": stat.st_size,
                    })
                except OSError:
                    continue
        return files

    async def sync_workspace(self, on_progress=None) -> dict:
        """Full incremental sync. Returns stats."""
        files = self._walk_files()
        current_paths = {f["rel_path"] for f in files}
        model = self._provider.model
        processed = 0
        skipped = 0
        deleted = 0
        total_chunks = 0

        # Delete removed files
        for rel_path in list(self._file_meta.keys()):
            if rel_path not in current_paths:
                await self._manager.delete_by_path_all(rel_path)
                self._bm25.remove_by_path(rel_path)
                del self._file_meta[rel_path]
                deleted += 1

        # Process files
        for i, f in enumerate(files):
            if on_progress:
                on_progress(i + 1, len(files), f["rel_path"])

            rel_path = f["rel_path"]
            meta = self._file_meta.get(rel_path)

            # Skip if unchanged and same model
            if meta and meta.get("modified_at") == f["modified_at"] and meta.get("model") == model:
                total_chunks += meta.get("chunk_count", 0)
                skipped += 1
                continue

            # Read and process
            try:
                text = Path(f["abs_path"]).read_text(errors="replace")
            except Exception:
                skipped += 1
                continue

            if len(text.strip()) < 20:
                skipped += 1
                continue

            chunks = chunk_text(text)
            if not chunks:
                skipped += 1
                continue

            # Embed
            embeddings = await self._provider.embed_batch(chunks)

            # Build DocumentChunks
            doc_chunks = [
                DocumentChunk(
                    id=f"{rel_path}:{idx}",
                    content=chunk,
                    embedding=emb,
                    metadata={"relPath": rel_path, "chunkIndex": idx, "workspacePath": self._config.workspace_path},
                )
                for idx, (chunk, emb) in enumerate(zip(chunks, embeddings))
            ]

            # Delete old, upsert new
            await self._manager.delete_by_path_all(rel_path)
            await self._manager.upsert_all(doc_chunks)

            # Update BM25
            for idx, chunk in enumerate(chunks):
                self._bm25.add_document({
                    "id": f"{rel_path}:{idx}",
                    "content": chunk,
                    "metadata": {"relPath": rel_path, "chunkIndex": idx},
                })

            # Update file meta
            self._file_meta[rel_path] = {
                "modified_at": f["modified_at"],
                "model": model,
                "chunk_count": len(chunks),
            }
            processed += 1
            total_chunks += len(chunks)

        self._save_meta()
        self._bm25.save(self._config.bm25_corpus_file)

        return {"processed": processed, "skipped": skipped, "deleted": deleted, "total_chunks": total_chunks}

    async def sync_file(self, rel_path: str, event: str) -> None:
        """Incremental single-file sync triggered by file watcher."""
        if event == "unlink":
            await self._manager.delete_by_path_all(rel_path)
            self._bm25.remove_by_path(rel_path)
            self._file_meta.pop(rel_path, None)
            self._save_meta()
            return

        abs_path = Path(self._config.workspace_path) / rel_path
        if not abs_path.exists():
            return

        ext = abs_path.suffix.lower()
        if ext not in TEXT_EXTENSIONS:
            return

        try:
            text = abs_path.read_text(errors="replace")
        except Exception:
            return

        if len(text.strip()) < 20:
            return

        chunks = chunk_text(text)
        if not chunks:
            return

        embeddings = await self._provider.embed_batch(chunks)

        doc_chunks = [
            DocumentChunk(
                id=f"{rel_path}:{idx}",
                content=chunk,
                embedding=emb,
                metadata={"relPath": rel_path, "chunkIndex": idx, "workspacePath": self._config.workspace_path},
            )
            for idx, (chunk, emb) in enumerate(zip(chunks, embeddings))
        ]

        await self._manager.delete_by_path_all(rel_path)
        await self._manager.upsert_all(doc_chunks)

        for idx, chunk in enumerate(chunks):
            self._bm25.add_document({
                "id": f"{rel_path}:{idx}",
                "content": chunk,
                "metadata": {"relPath": rel_path, "chunkIndex": idx},
            })

        stat = abs_path.stat()
        self._file_meta[rel_path] = {
            "modified_at": stat.st_mtime,
            "model": self._provider.model,
            "chunk_count": len(chunks),
        }
        self._save_meta()
        self._bm25.save(self._config.bm25_corpus_file)
