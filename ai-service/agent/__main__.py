import argparse
import asyncio

import uvicorn


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the iKiot AI Service")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    server = uvicorn.Server(uvicorn.Config(
        "agent.main:app", host=args.host, port=args.port, access_log=False,
    ))
    asyncio.run(server.serve(), loop_factory=asyncio.SelectorEventLoop)


if __name__ == "__main__":
    main()
