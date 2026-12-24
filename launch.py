"""Open an existing instance or start a single local workspace."""

import http.client
import webbrowser

from waitress import create_server

from app import create_app

HOST = "127.0.0.1"
PORT = 8766


def start():
    server = None
    probe = http.client.HTTPConnection(HOST, PORT, timeout=3)
    try:
        probe.request("GET", "/")
        if b"Agentic AI for Fraud Intelligence" not in probe.getresponse().read(8192):
            raise SystemExit("Port 8766 is already in use by another application.")
    except ConnectionRefusedError:
        server = create_server(create_app(), host=HOST, port=PORT, threads=6)
    finally:
        probe.close()
    url = f"http://{HOST}:{PORT}/"
    print(url)
    webbrowser.open(url)
    if server:
        print("Press Ctrl+C to stop the workspace.")
        server.run()


if __name__ == "__main__":
    start()
