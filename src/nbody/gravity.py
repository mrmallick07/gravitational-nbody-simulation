"""Direct summation. No mergers, distance floors or automatic softening."""

import numpy as np


def validate(x, m, G, eps):
    x, m = np.asarray(x, float), np.asarray(m, float)
    if x.ndim != 2 or x.shape[1] not in (2, 3) or m.shape != (len(x),) or not len(x):
        raise ValueError("Expected positions (N,2 or 3) and masses (N,)")
    if not (
        np.isfinite(x).all()
        and np.isfinite(m).all()
        and np.isfinite([G, eps]).all()
        and (m > 0).all()
        and G > 0
        and eps >= 0
    ):
        raise ValueError(
            "Finite state, positive masses and G, nonnegative softening required"
        )
    return x, m


def _numpy(x, m, G, eps):
    delta = x[None, :, :] - x[:, None, :]
    d2 = np.einsum("ijk,ijk->ij", delta, delta) + eps**2
    np.fill_diagonal(d2, np.inf)
    if np.any(d2 == 0):
        raise ValueError("Coincident particles: singular Newtonian interaction")
    return G * np.einsum("ij,ijk,j->ik", d2 ** (-1.5), delta, m)


def _loops(x, m, G, eps):
    # Visit unordered pairs once. Each mutual impulse has opposite signs.
    a = np.zeros_like(x)
    for i in range(len(x)):
        for j in range(i):
            s = eps * eps
            for k in range(x.shape[1]):
                s += (x[j, k] - x[i, k]) ** 2
            if s == 0:
                raise ValueError("Coincident particles: singular Newtonian interaction")
            scale = G / (s * np.sqrt(s))
            for k in range(x.shape[1]):
                f = scale * (x[j, k] - x[i, k])
                a[i, k] += m[j] * f
                a[j, k] -= m[i] * f
    return a


BACKENDS = {"numpy": _numpy, "python": _loops}
try:
    from numba import njit
except ImportError:
    pass
else:
    BACKENDS["numba"] = njit(cache=True)(_loops)


def acceleration(x, m, G=1.0, eps=0.0, backend="numpy"):
    """Accelerations in length/time². Exact coincidences require eps > 0."""
    x, m = validate(x, m, G, eps)
    return BACKENDS[backend](x, m, float(G), float(eps))


def pairs(x, m, G=1.0, eps=0.0):
    """Indices, actual squared distance and softened pair energy."""
    x, m = validate(x, m, G, eps)
    i, j = np.triu_indices(len(x), 1)
    r2 = np.sum((x[i] - x[j]) ** 2, axis=1)
    if eps == 0 and np.any(r2 == 0):
        raise ValueError("Singular pair potential")
    return i, j, r2, -G * m[i] * m[j] / np.sqrt(r2 + eps**2)


def potential(x, m, G=1.0, eps=0.0):
    return pairs(x, m, G, eps)[3].sum()
