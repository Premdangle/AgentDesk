"""Configuration and path management."""

from pathlib import Path
from pydantic import BaseModel


class AppConfig(BaseModel):
    workspace_path: str
    agentdesk_dir: str = ""
    rag_dir: str = ""
    chromadb_dir: str = ""

    def model_post_init(self, __context) -> None:
        base = Path(self.workspace_path) / ".agentdesk"
        self.agentdesk_dir = str(base)
        self.rag_dir = str(base / "rag")
        self.chromadb_dir = str(base / "chromadb")

        # Ensure directories exist
        Path(self.rag_dir).mkdir(parents=True, exist_ok=True)
        Path(self.chromadb_dir).mkdir(parents=True, exist_ok=True)

    @property
    def connections_file(self) -> Path:
        return Path(self.rag_dir) / "connections.json"

    @property
    def bm25_corpus_file(self) -> Path:
        return Path(self.rag_dir) / "bm25_corpus.json"

    @property
    def index_file(self) -> Path:
        return Path(self.agentdesk_dir) / "index" / "files.json"
