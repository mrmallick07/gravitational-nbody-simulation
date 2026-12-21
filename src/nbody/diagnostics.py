"""Mass-weighted invariants and instantaneous cluster statistics."""

import numpy as np
from .gravity import pairs, potential


def centre(x, m):
    return np.average(x, axis=0, weights=m)


def barycentric(x, v, m):
    m = np.asarray(m, float)
    return np.asarray(x) - centre(x, m), np.asarray(v) - centre(v, m), m


def kinetic(v, m):
    return 0.5 * np.sum(np.asarray(m)[:, None] * np.square(v))


def momentum(v, m):
    return np.asarray(m) @ v


def angular(x, v, m):
    """Return a 3-vector even for planar data."""
    if x.shape[1] == 2:
        x, v = (np.pad(z, ((0, 0), (0, 1))) for z in (x, v))
    return np.asarray(m) @ np.cross(x, v)


def energy(x, v, m, G=1.0, eps=0.0):
    return kinetic(v, m) + potential(x, m, G, eps)


def virial(x, v, m, G=1.0, eps=0.0):
    """Q=2T/|W| with internal kinetic energy and W=sum r.F."""
    _, _, r2, u = pairs(x, m, G, eps)
    W = np.sum(u * r2 / (r2 + eps**2))
    return 2 * kinetic(v - centre(v, m), m) / abs(W) if W else np.nan


def scaled_change(values, scale):
    """Signed relative change, using a characteristic scale near zero."""
    a = np.asarray(values)
    denom = abs(a[0]) if abs(a[0]) > np.sqrt(np.finfo(float).eps) * scale else scale
    return (a - a[0]) / denom if denom else a - a[0]


def cluster_stats(x, v, m, G=1.0, eps=0.0):
    """Instantaneous binding in COM frame. Escaper candidates require outward motion."""
    x, v, m = barycentric(x, v, m)
    i, j, _, u = pairs(x, m, G, eps)
    phi = np.bincount(i, u, minlength=len(m)) + np.bincount(j, u, minlength=len(m))
    unbound = 0.5 * np.sum(v * v, axis=1) + phi / m >= 0
    r = np.linalg.norm(x, axis=1)
    order = np.argsort(r)
    half = r[order[np.searchsorted(np.cumsum(m[order]), m.sum() / 2)]]
    K = kinetic(v, m)
    return dict(
        K=K,
        U=u.sum(),
        E=K + u.sum(),
        Q=virial(x, v, m, G, eps),
        half=half,
        sigma=np.sqrt(2 * K / (3 * m.sum())),
        bound=np.mean(~unbound),
        outward_unbound=np.mean(unbound & (np.sum(x * v, axis=1) > 0)),
    )


def density(x, m, edges):
    """Spherical shell mean mass density."""
    r = np.linalg.norm(x - centre(x, m), axis=1)
    return np.histogram(r, edges, weights=m)[0] / (4 * np.pi / 3 * np.diff(edges**3))
