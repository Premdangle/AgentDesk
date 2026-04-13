"""Caveman-style markdown compression endpoint."""

from pathlib import Path

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(tags=["compress"])


class CompressRequest(BaseModel):
    filepath: str  # absolute path to the file


class CompressResponse(BaseModel):
    success: bool
    original_chars: int
    compressed_chars: int
    savings_pct: float
    backup_path: str
    message: str


@router.post("/compress/file", response_model=CompressResponse)
async def compress_file(body: CompressRequest):
    filepath = Path(body.filepath).resolve()

    if not filepath.exists():
        raise HTTPException(status_code=404, detail=f"File not found: {filepath}")
    if not filepath.is_file():
        raise HTTPException(status_code=400, detail="Path is not a file")

    try:
        from ..compress_scripts.detect import should_compress
        from ..compress_scripts.compress import compress_file as do_compress
    except ImportError as e:
        raise HTTPException(status_code=500, detail=f"Compress scripts not available: {e}")

    if not should_compress(filepath):
        raise HTTPException(status_code=400, detail="File is not a natural language file (only .md, .txt supported)")

    original_text = filepath.read_text(errors="ignore")
    original_chars = len(original_text)

    try:
        success = do_compress(filepath)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    if not success:
        raise HTTPException(status_code=500, detail="Compression failed or was skipped — original unchanged")

    compressed_chars = len(filepath.read_text(errors="ignore"))
    savings = (1 - compressed_chars / max(1, original_chars)) * 100
    backup_path = str(filepath.with_name(filepath.stem + ".original.md"))

    return CompressResponse(
        success=True,
        original_chars=original_chars,
        compressed_chars=compressed_chars,
        savings_pct=round(savings, 1),
        backup_path=backup_path,
        message=f"Compressed {original_chars:,} → {compressed_chars:,} chars ({savings:.1f}% smaller). Backup: {backup_path}",
    )
