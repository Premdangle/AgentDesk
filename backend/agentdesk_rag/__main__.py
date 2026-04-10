"""Entry point: python -m agentdesk_rag --port-file /tmp/x.port --workspace-path /path"""

import argparse
import socket
import sys
from pathlib import Path

import uvicorn

from .server import create_app


def find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def main() -> None:
    parser = argparse.ArgumentParser(description="AgentDesk RAG Engine")
    parser.add_argument("--port-file", required=True, help="File to write the server port to")
    parser.add_argument("--workspace-path", required=True, help="Workspace directory path")
    parser.add_argument("--port", type=int, default=0, help="Fixed port (0 = auto)")
    args = parser.parse_args()

    port = args.port if args.port > 0 else find_free_port()

    # Write port file so Electron can discover us
    port_path = Path(args.port_file)
    port_path.write_text(str(port))

    print(f"[agentdesk-rag] Starting on http://127.0.0.1:{port}", file=sys.stderr)
    print(f"[agentdesk-rag] Workspace: {args.workspace_path}", file=sys.stderr)

    app = create_app(args.workspace_path)

    uvicorn.run(
        app,
        host="127.0.0.1",
        port=port,
        log_level="warning",
        access_log=False,
    )


if __name__ == "__main__":
    main()
