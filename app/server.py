"""Local, stateless interface to the same numerical package used in the notebooks."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import argparse
import numpy as np
from nbody import AU_G, integrate
from nbody.initial_conditions import binary, triple, solar, cluster
from nbody.diagnostics import angular, energy, centre, kinetic, virial, barycentric
from nbody.gravity import acceleration, BACKENDS

BACKEND = "numba" if "numba" in BACKENDS else "numpy"
HERE = Path(__file__).parent


def preset(name, n=100):
    choices = {
        "circle": (lambda: binary(), AU_G, 0, 0.002, 1.35),
        "ellipse": (lambda: binary(0.5), AU_G, 0, 0.002, 3.6),
        "binary": (lambda: binary(0.3, masses=(1.0, 1.0)), AU_G, 0, 0.002, 1.3),
        "solar": (solar, AU_G, 0, 0.0005, 34.0),
        "eight": (triple, 1.0, 0, 0.004, 1.35),
        "chaos": (lambda: triple("chaos"), 1.0, 0.16, 0.0005, 1.85),
        "cluster": (lambda: cluster(n), 1.0, 0.05, 0.002, 4.0),
        "custom": (lambda: binary(masses=(1.0, 0.5), G=1.0), 1.0, 0, 0.005, 1.5),
    }
    if not 1 <= n <= 500:
        raise ValueError("Use 1–500 particles")
    make, G, eps, h, view = choices[name]
    x, v, m = make()
    if name == "custom":
        # Give additional bodies distinct editable starting points.
        x, v, m = x[:n], v[:n], m[:n]
        if n > 2:
            phi = np.arange(n - 2) * 2 * np.pi / (n - 2)
            x = np.vstack([x, 2 * np.column_stack([np.cos(phi), np.sin(phi)])])
            v = np.vstack([v, 0.85 * np.column_stack([-np.sin(phi), np.cos(phi)])])
            m = np.r_[m, np.full(n - 2, 0.001)]
            view = 2.6
    if x.shape[1] == 2:
        x, v = (np.pad(r, ((0, 0), (0, 1))) for r in (x, v))
    return dict(x=x.tolist(), v=v.tolist(), m=m.tolist(), G=G, eps=eps, h=h, view=view)


def evolve(p):
    steps = int(p["steps"])
    if not 0 <= steps <= 120 or not 1 <= len(p["m"]) <= 500:
        raise ValueError("Batch out of range")
    G, eps = float(p["G"]), float(p["eps"])
    state = p["x"], p["v"], p["m"]
    if p.get("recenter"):
        state = barycentric(*state)
    s = integrate(
        state,
        float(p["h"]),
        steps,
        p["method"],
        G,
        eps,
        stride=max(1, steps // 4),
        backend=BACKEND,
    )
    x, v, m = s.x[-1], s.v[-1], s.m
    E = energy(x, v, m, G, eps)
    q = virial(x, v, m, G, eps)
    return dict(
        x=x.tolist(),
        v=v.tolist(),
        a=acceleration(x, m, G, eps, BACKEND).tolist(),
        path=s.x[1:].tolist(),
        E=E,
        scale=2 * kinetic(v, m) - E,
        L=angular(x, v, m).tolist(),
        C=centre(x, m).tolist(),
        Q=float(q) if np.isfinite(q) else None,
    )


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def respond(self, data, mime, status=200):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        asset = {
            "/": "index.html",
            "/style.css": "style.css",
            "/main.js": "main.js",
        }.get(self.path)
        if not asset:
            return self.send_error(404)
        mime = {"html": "text/html", "css": "text/css", "js": "text/javascript"}[
            asset.split(".")[-1]
        ]
        self.respond((HERE / asset).read_bytes(), mime + "; charset=utf-8")

    def do_POST(self):
        if self.path != "/run" or self.headers.get_content_type() != "application/json":
            return self.send_error(400)
        try:
            size = int(self.headers["Content-Length"])
            if not 0 < size <= 300000:
                raise ValueError("Request too large")
            p = json.loads(self.rfile.read(size))
            data = preset(p["preset"], int(p["n"])) if "preset" in p else evolve(p)
            encoded = json.dumps(data, allow_nan=False).encode()
        except (ValueError, TypeError, IndexError, KeyError, ArithmeticError) as exc:
            return self.respond(
                json.dumps({"error": str(exc)}).encode(), "application/json", 400
            )
        self.respond(encoded, "application/json")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    evolve(dict(**preset("circle"), steps=1, method="leapfrog"))
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        print(f"Open http://127.0.0.1:{args.port}", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
