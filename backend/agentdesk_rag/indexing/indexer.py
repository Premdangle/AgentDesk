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
    # TypeScript / JavaScript
    ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".d.ts",
    # Web
    ".html", ".htm", ".css", ".scss", ".sass", ".less", ".vue", ".svelte", ".astro",
    # Python
    ".py", ".pyw", ".pyi",
    # Systems languages
    ".go", ".rs", ".c", ".cpp", ".cc", ".cxx", ".h", ".hpp", ".hxx",
    ".java", ".kt", ".kts", ".scala", ".swift", ".m", ".mm",
    # JVM / .NET
    ".cs", ".fs", ".fsx", ".vb",
    # Ruby / PHP / Perl
    ".rb", ".rake", ".php", ".pl", ".pm",
    # Shell / scripting
    ".sh", ".bash", ".zsh", ".fish", ".ps1", ".psm1", ".bat", ".cmd",
    # Functional / other languages
    ".ex", ".exs", ".erl", ".hrl", ".clj", ".cljs", ".hs", ".lhs",
    ".ml", ".mli", ".lua", ".dart", ".r", ".jl",
    # Data & config
    ".json", ".jsonl", ".ndjson", ".yaml", ".yml", ".toml", ".xml",
    ".csv", ".tsv", ".ini", ".cfg", ".conf", ".config", ".properties",
    ".env", ".env.example", ".env.local", ".env.production",
    # SQL & query languages
    ".sql", ".graphql", ".gql", ".sparql",
    # Docs & markup
    ".md", ".mdx", ".rst", ".txt", ".text", ".tex", ".adoc", ".asciidoc",
    ".org", ".wiki", ".textile",
    # Notebooks
    ".ipynb",
    # Infrastructure / DevOps
    ".tf", ".tfvars", ".hcl", ".dockerfile", ".containerfile",
    ".nginx", ".htaccess",
    # Build / package files
    ".lock", ".makefile", ".mk", ".cmake", ".gradle", ".bazel",
    ".prisma", ".proto",
    # dotfiles / no-extension configs
    ".gitignore", ".gitattributes", ".editorconfig", ".eslintrc",
    ".prettierrc", ".babelrc", ".npmrc", ".nvmrc", ".tool-versions",
}

IGNORED_DIRS = {".agentdesk", "node_modules", ".git", "dist", "build", "__pycache__", ".venv", "venv"}
MAX_FILE_SIZE = 200_000_000  # 200 MB

# Binary formats that need special extraction (not readable as plain text)
BINARY_EXTENSIONS = {".docx", ".xlsx", ".xlsm", ".xltx", ".pptx", ".pptm", ".epub"}

ALL_EXTENSIONS = TEXT_EXTENSIONS | BINARY_EXTENSIONS


def _extract_text(abs_path: Path) -> str:
    """Read a file and return its plain text content regardless of format."""
    ext = abs_path.suffix.lower()

    if ext == ".docx":
        try:
            import docx as python_docx
            doc = python_docx.Document(str(abs_path))
            parts = [p.text for p in doc.paragraphs if p.text.strip()]
            for table in doc.tables:
                for row in table.rows:
                    for cell in row.cells:
                        if cell.text.strip():
                            parts.append(cell.text.strip())
            return "\n\n".join(parts)
        except Exception:
            return ""

    if ext in (".xlsx", ".xlsm", ".xltx"):
        try:
            import openpyxl
            import io as _io
            wb = openpyxl.load_workbook(str(abs_path), read_only=True, data_only=True)
            sections = []
            for sheet_name in wb.sheetnames:
                ws = wb[sheet_name]
                rows = []
                for i, row in enumerate(ws.iter_rows(values_only=True)):
                    if i >= 500:
                        break
                    row_str = "\t".join("" if v is None else str(v) for v in row)
                    if row_str.strip():
                        rows.append(row_str)
                if rows:
                    sections.append(f"=== {sheet_name} ===\n" + "\n".join(rows))
            wb.close()
            return "\n\n".join(sections)
        except Exception:
            return ""

    if ext in (".pptx", ".pptm"):
        try:
            from pptx import Presentation
            prs = Presentation(str(abs_path))
            slides = []
            for i, slide in enumerate(prs.slides, 1):
                texts = [shape.text.strip() for shape in slide.shapes
                         if hasattr(shape, "text") and shape.text.strip()]
                if texts:
                    slides.append(f"--- Slide {i} ---\n" + "\n".join(texts))
            return "\n\n".join(slides)
        except Exception:
            return ""

    if ext == ".epub":
        try:
            import ebooklib
            from ebooklib import epub
            from html.parser import HTMLParser

            class _Strip(HTMLParser):
                def __init__(self):
                    super().__init__()
                    self.parts: list[str] = []
                def handle_data(self, d: str) -> None:
                    if d.strip():
                        self.parts.append(d.strip())

            book = epub.read_epub(str(abs_path))
            chapters = []
            for item in book.get_items_of_type(ebooklib.ITEM_DOCUMENT):
                parser = _Strip()
                parser.feed(item.get_content().decode("utf-8", errors="replace"))
                chapter_text = " ".join(parser.parts)
                if chapter_text.strip():
                    chapters.append(chapter_text)
            return "\n\n".join(chapters)
        except Exception:
            return ""

    # Plain text fallback
    return abs_path.read_text(errors="replace")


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
                if ext not in ALL_EXTENSIONS:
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
                text = _extract_text(Path(f["abs_path"]))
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
        if ext not in ALL_EXTENSIONS:
            return

        try:
            text = _extract_text(abs_path)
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
