"""
File context builder endpoint.
POST /api/v1/file/context

Accepts any file upload, extracts content intelligently,
and returns structured context ready for injection into AI prompts.
"""

import io
import json
import csv
import zipfile
import re
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, UploadFile, File, HTTPException
from pydantic import BaseModel

router = APIRouter()


class FileContext(BaseModel):
    name: str
    ext: str
    size_bytes: int
    content_type: str          # 'code' | 'data' | 'document' | 'pdf' | 'image' | 'archive' | 'unknown'
    summary: str               # one-line description
    context_block: str         # full context string ready to inject into prompt
    truncated: bool = False


MAX_TEXT_CHARS = 80_000        # ~20k tokens — hard cap per file


# ── Helpers ──────────────────────────────────────────────────────────────────

def _truncate(text: str, limit: int = MAX_TEXT_CHARS) -> tuple[str, bool]:
    if len(text) <= limit:
        return text, False
    return text[:limit] + "\n\n[... truncated — file too large ...]", True


def _extract_code_structure(text: str, ext: str) -> str:
    """Extract top-level declarations from code files for a compact summary."""
    lines = text.splitlines()
    structure = []

    # Language-specific patterns
    patterns = {
        "python": r"^(class |def |async def )",
        "js_ts":  r"^(export |function |class |const |let |var |async function |export default )",
        "go":     r"^(func |type |var |const |package )",
        "rust":   r"^(pub |fn |struct |enum |trait |impl |mod )",
        "java":   r"^(public |private |protected |class |interface |enum )",
        "ruby":   r"^(class |module |def )",
        "php":    r"^(function |class |interface |trait )",
        "c_cpp":  r"^(struct |class |typedef |void |int |char |float |double |bool |auto |template )",
    }

    lang = (
        "python" if ext in ("py", "pyx", "pyi") else
        "js_ts" if ext in ("js", "ts", "tsx", "jsx", "mjs", "cjs") else
        "go" if ext == "go" else
        "rust" if ext == "rs" else
        "java" if ext in ("java", "kt", "scala") else
        "ruby" if ext == "rb" else
        "php" if ext == "php" else
        "c_cpp" if ext in ("c", "cpp", "cc", "h", "hpp") else
        None
    )

    if lang and lang in patterns:
        pat = re.compile(patterns[lang])
        for i, line in enumerate(lines[:500]):  # scan first 500 lines
            stripped = line.strip()
            if pat.match(stripped) and len(stripped) < 120:
                structure.append(f"  L{i+1}: {stripped[:100]}")

    return "\n".join(structure[:60]) if structure else ""


def _csv_context(raw: str, name: str) -> FileContext:
    lines = raw.strip().splitlines()
    if not lines:
        return FileContext(name=name, ext="csv", size_bytes=len(raw),
                          content_type="data", summary="Empty CSV",
                          context_block="[Empty CSV file]")

    try:
        reader = csv.reader(io.StringIO(raw))
        rows = list(reader)
        headers = rows[0] if rows else []
        data_rows = rows[1:]
        row_count = len(data_rows)

        # Build a preview (first 20 rows)
        preview_rows = data_rows[:20]
        preview = [",".join(headers)]
        for row in preview_rows:
            preview.append(",".join(str(c) for c in row))

        summary = f"CSV with {row_count} rows × {len(headers)} columns: {', '.join(headers[:8])}"
        if len(headers) > 8:
            summary += f" (+{len(headers)-8} more)"

        context = (
            f"[CSV File: {name}]\n"
            f"Rows: {row_count} | Columns: {len(headers)}\n"
            f"Headers: {', '.join(headers)}\n\n"
            f"Preview (first {min(20, row_count)} rows):\n"
            + "\n".join(preview)
        )
        truncated = row_count > 20
        if truncated:
            context += f"\n\n[... {row_count - 20} more rows not shown ...]"

        return FileContext(name=name, ext="csv", size_bytes=len(raw),
                          content_type="data", summary=summary,
                          context_block=context, truncated=truncated)
    except Exception:
        text, trunc = _truncate(raw)
        return FileContext(name=name, ext="csv", size_bytes=len(raw),
                          content_type="data", summary=f"CSV file ({len(lines)} lines)",
                          context_block=f"[CSV File: {name}]\n\n{text}", truncated=trunc)


def _json_context(raw: str, name: str) -> FileContext:
    try:
        data = json.loads(raw)
        pretty = json.dumps(data, indent=2, ensure_ascii=False)
        text, trunc = _truncate(pretty)

        # Build structural summary
        if isinstance(data, list):
            summary = f"JSON array with {len(data)} items"
            if data and isinstance(data[0], dict):
                summary += f", keys: {', '.join(list(data[0].keys())[:6])}"
        elif isinstance(data, dict):
            summary = f"JSON object with keys: {', '.join(list(data.keys())[:8])}"
        else:
            summary = f"JSON value: {type(data).__name__}"

        return FileContext(name=name, ext="json", size_bytes=len(raw),
                          content_type="data", summary=summary,
                          context_block=f"[JSON File: {name}]\n{summary}\n\n{text}",
                          truncated=trunc)
    except json.JSONDecodeError as e:
        text, trunc = _truncate(raw)
        return FileContext(name=name, ext="json", size_bytes=len(raw),
                          content_type="data", summary=f"JSON file (parse error: {e})",
                          context_block=f"[JSON File: {name}]\n\n{text}", truncated=trunc)


def _code_context(raw: str, name: str, ext: str) -> FileContext:
    structure = _extract_code_structure(raw, ext)
    text, trunc = _truncate(raw)
    lines = raw.count("\n") + 1

    summary = f"{ext.upper()} file, {lines} lines"
    if structure:
        summary += f" — {structure.count(chr(10)) + 1} top-level declarations"

    context = f"[Code File: {name}]\nLines: {lines}\n"
    if structure:
        context += f"\nStructure:\n{structure}\n"
    context += f"\nFull content:\n```{ext}\n{text}\n```"

    return FileContext(name=name, ext=ext, size_bytes=len(raw),
                      content_type="code", summary=summary,
                      context_block=context, truncated=trunc)


def _document_context(raw: str, name: str, ext: str) -> FileContext:
    lines = raw.splitlines()
    text, trunc = _truncate(raw)

    # Extract headings for markdown
    headings = []
    if ext in ("md", "mdx", "rst"):
        for line in lines[:200]:
            if re.match(r"^#{1,3}\s", line) or re.match(r"^[=-]{3,}$", line):
                headings.append(line.strip())

    summary = f"{ext.upper()} document, {len(lines)} lines"
    if headings:
        summary += f" — sections: {', '.join(h.lstrip('#').strip() for h in headings[:4])}"

    context = f"[Document: {name}]\nLines: {len(lines)}\n"
    if headings:
        context += f"\nHeadings:\n" + "\n".join(f"  {h}" for h in headings[:20]) + "\n"
    context += f"\nContent:\n{text}"

    return FileContext(name=name, ext=ext, size_bytes=len(raw),
                      content_type="document", summary=summary,
                      context_block=context, truncated=trunc)


def _pdf_context(data: bytes, name: str) -> FileContext:
    try:
        import pdf2text_fallback  # noqa
    except ImportError:
        pass

    try:
        import pdfminer  # noqa
        from pdfminer.high_level import extract_text as pdfminer_extract
        raw = pdfminer_extract(io.BytesIO(data))
    except ImportError:
        try:
            import pypdf
            reader = pypdf.PdfReader(io.BytesIO(data))
            raw = "\n\n".join(
                page.extract_text() or "" for page in reader.pages
            )
            num_pages = len(reader.pages)
        except ImportError:
            try:
                import pdf_parse  # noqa
            except ImportError:
                pass
            # Fallback: use pdf-parse-style approach
            return FileContext(name=name, ext="pdf", size_bytes=len(data),
                              content_type="pdf", summary="PDF file (install pypdf for text extraction)",
                              context_block=f"[PDF File: {name}]\n[Install pypdf: pip install pypdf]")

        text, trunc = _truncate(raw)
        summary = f"PDF, {num_pages} pages"
        context = f"[PDF File: {name}]\nPages: {num_pages}\n\n{text}"
        return FileContext(name=name, ext="pdf", size_bytes=len(data),
                          content_type="pdf", summary=summary,
                          context_block=context, truncated=trunc)
    except Exception as e:
        return FileContext(name=name, ext="pdf", size_bytes=len(data),
                          content_type="pdf", summary="PDF file",
                          context_block=f"[PDF File: {name}]\n[Error extracting text: {e}]")

    text, trunc = _truncate(raw)
    summary = f"PDF document"
    return FileContext(name=name, ext="pdf", size_bytes=len(data),
                      content_type="pdf", summary=summary,
                      context_block=f"[PDF File: {name}]\n\n{text}", truncated=trunc)


def _docx_context(data: bytes, name: str) -> FileContext:
    try:
        import docx as python_docx
        doc = python_docx.Document(io.BytesIO(data))
        paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
        # Also extract table cells
        for table in doc.tables:
            for row in table.rows:
                for cell in row.cells:
                    if cell.text.strip():
                        paragraphs.append(cell.text.strip())
        raw = "\n\n".join(paragraphs)
        text, trunc = _truncate(raw)
        summary = f"Word document, {len(paragraphs)} paragraphs"
        return FileContext(name=name, ext="docx", size_bytes=len(data),
                          content_type="document", summary=summary,
                          context_block=f"[Word Document: {name}]\n\n{text}", truncated=trunc)
    except ImportError:
        return FileContext(name=name, ext="docx", size_bytes=len(data),
                          content_type="document", summary="Word document",
                          context_block=f"[Word Document: {name}]\n[python-docx not installed]")
    except Exception as e:
        return FileContext(name=name, ext="docx", size_bytes=len(data),
                          content_type="document", summary="Word document",
                          context_block=f"[Word Document: {name}]\n[Error: {e}]")


def _xlsx_context(data: bytes, name: str, ext: str = "xlsx") -> FileContext:
    try:
        import openpyxl
        wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        sections = []
        for sheet_name in wb.sheetnames:
            ws = wb[sheet_name]
            rows = []
            for i, row in enumerate(ws.iter_rows(values_only=True)):
                if i >= 200:
                    rows.append(f"[... {ws.max_row - 200} more rows ...]")
                    break
                row_str = "\t".join("" if v is None else str(v) for v in row)
                if row_str.strip():
                    rows.append(row_str)
            if rows:
                sections.append(f"=== Sheet: {sheet_name} ===\n" + "\n".join(rows))
        wb.close()
        raw = "\n\n".join(sections)
        text, trunc = _truncate(raw)
        summary = f"Excel workbook, {len(wb.sheetnames)} sheet(s)"
        return FileContext(name=name, ext=ext, size_bytes=len(data),
                          content_type="data", summary=summary,
                          context_block=f"[Excel File: {name}]\n\n{text}", truncated=trunc)
    except ImportError:
        return FileContext(name=name, ext=ext, size_bytes=len(data),
                          content_type="data", summary="Excel file",
                          context_block=f"[Excel File: {name}]\n[openpyxl not installed]")
    except Exception as e:
        return FileContext(name=name, ext=ext, size_bytes=len(data),
                          content_type="data", summary="Excel file",
                          context_block=f"[Excel File: {name}]\n[Error: {e}]")


def _pptx_context(data: bytes, name: str) -> FileContext:
    try:
        from pptx import Presentation
        prs = Presentation(io.BytesIO(data))
        slides_text = []
        for i, slide in enumerate(prs.slides, 1):
            texts = []
            for shape in slide.shapes:
                if hasattr(shape, "text") and shape.text.strip():
                    texts.append(shape.text.strip())
            if texts:
                slides_text.append(f"--- Slide {i} ---\n" + "\n".join(texts))
        raw = "\n\n".join(slides_text)
        text, trunc = _truncate(raw)
        summary = f"PowerPoint presentation, {len(prs.slides)} slides"
        return FileContext(name=name, ext="pptx", size_bytes=len(data),
                          content_type="document", summary=summary,
                          context_block=f"[PowerPoint: {name}]\nSlides: {len(prs.slides)}\n\n{text}",
                          truncated=trunc)
    except ImportError:
        return FileContext(name=name, ext="pptx", size_bytes=len(data),
                          content_type="document", summary="PowerPoint presentation",
                          context_block=f"[PowerPoint: {name}]\n[python-pptx not installed]")
    except Exception as e:
        return FileContext(name=name, ext="pptx", size_bytes=len(data),
                          content_type="document", summary="PowerPoint presentation",
                          context_block=f"[PowerPoint: {name}]\n[Error: {e}]")


def _epub_context(data: bytes, name: str) -> FileContext:
    try:
        import ebooklib
        from ebooklib import epub
        from html.parser import HTMLParser

        class _Strip(HTMLParser):
            def __init__(self):
                super().__init__()
                self.parts: list[str] = []
            def handle_data(self, d):
                if d.strip():
                    self.parts.append(d.strip())

        book = epub.read_epub(io.BytesIO(data))  # type: ignore[arg-type]
        chapters = []
        for item in book.get_items_of_type(ebooklib.ITEM_DOCUMENT):
            parser = _Strip()
            parser.feed(item.get_content().decode("utf-8", errors="replace"))
            chapter_text = " ".join(parser.parts)
            if chapter_text.strip():
                chapters.append(chapter_text)

        raw = "\n\n".join(chapters)
        text, trunc = _truncate(raw)
        title = book.get_metadata("DC", "title")
        title_str = title[0][0] if title else name
        summary = f"EPUB: {title_str}, {len(chapters)} chapters"
        return FileContext(name=name, ext="epub", size_bytes=len(data),
                          content_type="document", summary=summary,
                          context_block=f"[EPUB: {title_str}]\n\n{text}", truncated=trunc)
    except ImportError:
        return FileContext(name=name, ext="epub", size_bytes=len(data),
                          content_type="document", summary="EPUB book",
                          context_block=f"[EPUB: {name}]\n[ebooklib not installed]")
    except Exception as e:
        return FileContext(name=name, ext="epub", size_bytes=len(data),
                          content_type="document", summary="EPUB book",
                          context_block=f"[EPUB: {name}]\n[Error: {e}]")


def _archive_context(data: bytes, name: str) -> FileContext:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            entries = z.namelist()
            dirs = set()
            files = []
            for e in entries:
                parts = e.split("/")
                if len(parts) > 1:
                    dirs.add(parts[0])
                files.append(e)

            tree = "\n".join(f"  {f}" for f in sorted(files)[:100])
            if len(files) > 100:
                tree += f"\n  ... and {len(files)-100} more files"

            summary = f"ZIP archive with {len(files)} files"
            context = (
                f"[Archive: {name}]\n"
                f"Files: {len(files)} | Directories: {len(dirs)}\n\n"
                f"Contents:\n{tree}"
            )
            return FileContext(name=name, ext="zip", size_bytes=len(data),
                              content_type="archive", summary=summary,
                              context_block=context)
    except Exception:
        return FileContext(name=name, ext="zip", size_bytes=len(data),
                          content_type="archive", summary="Archive file",
                          context_block=f"[Archive: {name}]\n[Could not read archive contents]")


# ── Route ─────────────────────────────────────────────────────────────────────

CODE_EXTS = {
    "py", "pyx", "pyi", "js", "mjs", "cjs", "ts", "tsx", "jsx",
    "go", "rs", "java", "kt", "swift", "c", "cpp", "cc", "h", "hpp",
    "cs", "php", "rb", "lua", "dart", "ex", "exs", "erl", "clj",
    "hs", "ml", "fs", "fsx", "vue", "svelte", "astro", "r", "m",
    "sh", "bash", "zsh", "fish", "ps1", "bat", "cmd",
    "sql", "graphql", "gql", "prisma",
    "tf", "tfvars", "hcl",
    "dockerfile", "makefile",
}

DOC_EXTS = {"txt", "md", "mdx", "rst", "adoc", "tex", "rtf"}
DATA_EXTS = {"yaml", "yml", "toml", "xml", "ini", "conf", "config", "env", "properties"}
IMAGE_EXTS = {"png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "ico"}
ARCHIVE_EXTS = {"zip", "tar", "gz", "tgz", "bz2", "7z", "rar"}


@router.post("/file/context", response_model=FileContext)
async def build_file_context(file: UploadFile = File(...)):
    """
    Upload any file and get back structured context ready for AI injection.
    """
    data = await file.read()
    name = file.filename or "unknown"
    ext = Path(name).suffix.lstrip(".").lower()
    size = len(data)

    # ── PDF ──────────────────────────────────────────────────────────────
    if ext == "pdf":
        return _pdf_context(data, name)

    # ── Office / EPUB ─────────────────────────────────────────────────────
    if ext == "docx":
        return _docx_context(data, name)
    if ext in ("xlsx", "xlsm", "xltx", "xltm"):
        return _xlsx_context(data, name, ext)
    if ext in ("pptx", "pptm"):
        return _pptx_context(data, name)
    if ext == "epub":
        return _epub_context(data, name)

    # ── Image ─────────────────────────────────────────────────────────────
    if ext in IMAGE_EXTS:
        return FileContext(
            name=name, ext=ext, size_bytes=size,
            content_type="image",
            summary=f"Image file ({ext.upper()}, {size/1024:.1f} KB) — send via vision API",
            context_block=f"[Image: {name}] — {size/1024:.1f} KB — use vision API to analyze",
        )

    # ── Archive ───────────────────────────────────────────────────────────
    if ext in ARCHIVE_EXTS or ext == "zip":
        return _archive_context(data, name)

    # ── Try decode as text ────────────────────────────────────────────────
    try:
        raw = data.decode("utf-8", errors="replace")
    except Exception:
        return FileContext(
            name=name, ext=ext, size_bytes=size,
            content_type="unknown",
            summary=f"Binary file ({ext.upper()}, {size/1024:.1f} KB)",
            context_block=f"[Binary File: {name}]\nSize: {size/1024:.1f} KB\nType: {file.content_type or 'unknown'}\n[Cannot display binary content]",
        )

    # ── CSV ───────────────────────────────────────────────────────────────
    if ext == "csv":
        return _csv_context(raw, name)

    # ── JSON / JSONL ──────────────────────────────────────────────────────
    if ext in ("json", "jsonl"):
        if ext == "jsonl":
            lines = [l for l in raw.splitlines() if l.strip()]
            preview = "\n".join(lines[:20])
            text, trunc = _truncate(preview)
            return FileContext(name=name, ext=ext, size_bytes=size,
                              content_type="data", summary=f"JSONL file with {len(lines)} records",
                              context_block=f"[JSONL File: {name}]\nRecords: {len(lines)}\n\nFirst 20 records:\n{text}",
                              truncated=trunc)
        return _json_context(raw, name)

    # ── Code files ────────────────────────────────────────────────────────
    if ext in CODE_EXTS or name.lower() in ("dockerfile", "makefile", "gemfile", "rakefile", "procfile"):
        return _code_context(raw, name, ext or "txt")

    # ── Document files ────────────────────────────────────────────────────
    if ext in DOC_EXTS:
        return _document_context(raw, name, ext or "txt")

    # ── Data/config files ─────────────────────────────────────────────────
    if ext in DATA_EXTS:
        text, trunc = _truncate(raw)
        lines = raw.count("\n") + 1
        return FileContext(name=name, ext=ext, size_bytes=size,
                          content_type="data", summary=f"{ext.upper()} config/data file, {lines} lines",
                          context_block=f"[Config File: {name}]\nLines: {lines}\n\n{text}",
                          truncated=trunc)

    # ── Fallback: treat as plain text ─────────────────────────────────────
    text, trunc = _truncate(raw)
    lines = raw.count("\n") + 1
    return FileContext(name=name, ext=ext or "?", size_bytes=size,
                      content_type="document", summary=f"Text file, {lines} lines",
                      context_block=f"[File: {name}]\nLines: {lines}\n\n{text}",
                      truncated=trunc)
