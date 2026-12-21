"""Reproducible initial states. All returned arrays are barycentric."""

from pathlib import Path
import numpy as np
from scipy.spatial.transform import Rotation
from .constants import AU_G, EARTH
from .diagnostics import barycentric, virial
from .orbital_elements import kepler


def binary(e=0.0, peri=1.0, masses=(1.0, EARTH), G=AU_G):
    """Start at periapsis, with the relative velocity along +y."""
    if e < 0 or peri <= 0 or len(masses) != 2 or min(masses) <= 0 or G <= 0:
        raise ValueError("Invalid conic parameters")
    speed = np.sqrt(G * sum(masses) * (1 + e) / peri)
    return barycentric([[0.0, 0.0], [peri, 0.0]], [[0.0, 0.0], [0.0, speed]], masses)


def planets(path=None):
    if path is None:
        path = (
            Path(__file__).resolve().parents[2] / "data/initial_conditions/planets.csv"
        )
        if not path.is_file():
            from importlib.resources import files

            path = files("nbody_inputs").joinpath("planets.csv")
    return np.genfromtxt(path, delimiter=",", names=True, dtype=None, encoding="utf8")


def solar(path=None, jupiter=True):
    x, v, m = [[0.0] * 3], [[0.0] * 3], [1.0]
    for name, gm, a, e, inc, L, peri, node in planets(path):
        if not jupiter and name == "Jupiter":
            continue
        mass = gm / 132712440041.279419
        E = kepler(np.deg2rad(L - peri), e)
        c, s, b = np.cos(E), np.sin(E), np.sqrt(1 - e * e)
        # Intrinsic ZXZ takes the perifocal basis into the ecliptic.
        rot = Rotation.from_euler("ZXZ", [node, inc, peri - node], degrees=True)
        x.append(rot.apply([a * (c - e), a * b * s, 0]))
        v.append(
            rot.apply([-s, b * c, 0]) * np.sqrt(AU_G * (1 + mass) / a) / (1 - e * c)
        )
        m.append(mass)
    return barycentric(x, v, m)


def triple(kind="eight", delta=0.0):
    """G=1. Perturb body zero in x before removing bulk motion."""
    m = np.ones(3)
    if kind == "eight":
        x = np.array([[-0.97000436, 0.24308753], [0.97000436, -0.24308753], [0.0, 0.0]])
        # Reverse Montgomery’s velocities. This follows the orbit backwards.
        v = np.array([[0.466203685, 0.43236573]] * 2 + [[0.0, 0.0]])
        v[2] = -2 * v[0]
    elif kind == "triangle":
        phi = np.arange(3) * 2 * np.pi / 3
        x = np.column_stack((np.cos(phi), np.sin(phi))) / np.sqrt(3)
        v = np.sqrt(3) * np.column_stack((-x[:, 1], x[:, 0]))
    elif kind == "hierarchy":
        x = np.array([[-0.5, 0], [0.5, 0], [6.0, 0]])
        v = np.array([[0, -1 / np.sqrt(2)], [0, 1 / np.sqrt(2)], [0, np.sqrt(3 / 6)]])
    elif kind == "chaos":
        x = np.array([[-1.0, 0.0], [1.0, 0.0], [0.25, 0.85]])
        v = np.array([[0.1, 0.35], [-0.2, -0.25], [0.1, -0.1]])
    else:
        raise ValueError("Unknown triple")
    x[0, 0] += delta
    return barycentric(x, v, m)


def cluster(n=100, Q=1.0, eps=0.05, seed=42, profile="plummer", spread=0.0):
    """M=G=scale radius=1. Isotropic Gaussian velocities, not an equilibrium DF."""
    if n < 2 or Q < 0 or spread < 0:
        raise ValueError("Invalid cluster parameters")
    rng = np.random.default_rng(seed)
    m = rng.lognormal(0, spread, n)
    m /= m.sum()
    u = rng.random(n)
    if profile == "uniform":
        r = u ** (1 / 3)
    elif profile == "plummer":
        r = 1 / np.sqrt(u ** (-2 / 3) - 1)
    else:
        raise ValueError("Unknown profile")
    direction = rng.normal(size=(n, 3))
    x = r[:, None] * direction / np.linalg.norm(direction, axis=1)[:, None]
    x, v, m = barycentric(x, rng.normal(size=(n, 3)), m)
    v *= np.sqrt(Q / virial(x, v, m, eps=eps))
    return x, v, m
