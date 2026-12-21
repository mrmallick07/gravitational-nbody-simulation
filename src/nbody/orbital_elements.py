"""Relative coordinates for unsoftened two-body motion."""

import numpy as np
from .diagnostics import angular


def elements(x, v, m, G=1.0):
    """Return two-body relative elements. Supply exactly two unsoftened bodies."""
    if len(m) != 2 or len(x) != 2 or len(v) != 2:
        raise ValueError("Select exactly two bodies")
    r, w = x[1] - x[0], v[1] - v[0]
    d = np.linalg.norm(r)
    if d == 0:
        raise ValueError("Undefined orbit at collision")
    mu = G * sum(m)
    specific = 0.5 * w @ w - mu / d
    e = np.linalg.norm(((w @ w - mu / d) * r - (r @ w) * w) / mu)
    a = -mu / (2 * specific) if abs(specific) > 1e-14 * mu / d else np.inf
    h = angular(r[None], w[None], [1.0])
    return dict(
        radius=d,
        e=e,
        a=a,
        peri=h @ h / (mu * (1 + e)),
        apo=a * (1 + e) if a > 0 else np.inf,
        period=2 * np.pi * np.sqrt(a**3 / mu) if a > 0 else np.inf,
        escape=np.sqrt(2 * mu / d),
        L=h * np.prod(m) / sum(m),
    )


def phase(r):
    return np.unwrap(np.arctan2(r[:, 1], r[:, 0]))


def first_period(t, r):
    angles = phase(r)
    # Map a retrograde revolution to increasing angle as well.
    if angles[-1] < angles[0]:
        angles = -angles
    target = angles[0] + 2 * np.pi
    crossings = np.flatnonzero(angles >= target)
    if not len(crossings):
        return np.nan
    i = crossings[0]
    return np.interp(target, angles[i - 1 : i + 1], t[i - 1 : i + 1])


def kepler(M, e):
    """Solve elliptic Kepler equation by Newton iteration."""
    if not 0 <= e < 1:
        raise ValueError("Elliptic orbit required")
    M = (np.asarray(M) + np.pi) % (2 * np.pi) - np.pi
    E = M + 0.85 * e * np.sign(np.sin(M))
    for _ in range(50):
        step = (E - e * np.sin(E) - M) / (1 - e * np.cos(E))
        E -= step
        if np.max(abs(step)) < 1e-13:
            return E
    raise ArithmeticError("Kepler solve did not converge")
