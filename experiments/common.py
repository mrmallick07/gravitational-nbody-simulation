"""Small CSV outputs and shared experimental conventions."""

import csv
from pathlib import Path
import numpy as np
from nbody.gravity import BACKENDS
from nbody import integrate, AU_G
from nbody.initial_conditions import binary

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data/results"
FAST = "numba" if "numba" in BACKENDS else "numpy"
STATE = binary()
P = 1 / np.sqrt(STATE[2].sum())


def warm():
    integrate(STATE, 0.001, 2, G=AU_G, backend=FAST)


def save(name, rows):
    OUT.mkdir(parents=True, exist_ok=True)
    with (OUT / (name + ".csv")).open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def two_series(s):
    """2D barycentric conserved quantities, evaluated at each stored sample."""
    r, v = s.relative()
    d = np.linalg.norm(r, axis=1)
    E = 0.5 * np.sum(s.m[None, :, None] * s.v**2, axis=(1, 2)) - AU_G * np.prod(s.m) / d
    L = (s.x[:, :, 0] * s.v[:, :, 1] - s.x[:, :, 1] * s.v[:, :, 0]) @ s.m
    mom = np.sum(s.v * s.m[None, :, None], axis=1)
    return r, v, d, E, L, mom
