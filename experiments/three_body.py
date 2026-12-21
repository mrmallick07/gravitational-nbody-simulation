"""Finite-time divergence. No exponential or asymptotic exponent is assumed."""

import numpy as np
from nbody import integrate, reference
from nbody.initial_conditions import triple
from nbody.diagnostics import centre, angular, energy
from experiments.common import FAST, save


def distance(a, b, R=1.0, V=1.0):
    """Dimensionless RMS over bodies, with common length and speed units."""
    return np.sqrt(
        np.sum(((a.x - b.x) / R) ** 2 + ((a.v - b.v) / V) ** 2, axis=2).mean(axis=1)
    )


def chaotic(method, h, delta=0.0):
    return integrate(
        triple("chaos", delta),
        h,
        round(24 / h),
        method,
        eps=0.16,
        stride=round(0.02 / h),
        backend=FAST,
    )


def main():
    tracks = []
    log = []
    for name, T in zip(
        ["eight", "triangle", "hierarchy", "chaos"], [6.326, 3.628, 54, 24]
    ):
        eps = 0.16 if name == "chaos" else 0.0
        s = integrate(
            triple(name),
            0.001,
            round(T * 1000),
            "rk4",
            eps=eps,
            stride=10,
            backend=FAST,
        )
        E0 = energy(s.x[0], s.v[0], s.m, eps=eps)
        L0 = angular(s.x[0], s.v[0], s.m)
        for t, x, v in zip(s.t, s.x, s.v):
            log.append(
                dict(
                    case=name,
                    t=t,
                    com=np.linalg.norm(centre(x, s.m)),
                    dL=np.linalg.norm(angular(x, v, s.m) - L0),
                    dE=(energy(x, v, s.m, eps=eps) - E0) / abs(E0),
                )
            )
            tracks.append(
                dict(
                    case=name,
                    t=t,
                    **{
                        f"{axis}{i}": x[i, j]
                        for i in range(3)
                        for j, axis in enumerate("xy")
                    },
                )
            )
    save("triple_tracks", tracks)
    save("triple_log", log)
    rows = []
    t = np.arange(1201) * 0.02
    base = reference(triple("chaos"), t, eps=0.16)
    other = reference(triple("chaos", 1e-6), t, eps=0.16)
    true_sep = distance(base, other)
    for method, h in [
        ("rk4", 0.002),
        ("rk4", 0.001),
        ("leapfrog", 0.001),
        ("leapfrog", 0.0005),
    ]:
        a = chaotic(method, h)
        for delta in (
            [1.0e-8, 1.0e-6, 1.0e-4] if method == "rk4" and h == 0.001 else [1.0e-6]
        ):
            b = chaotic(method, h, delta)
            for time, d, num, ref in zip(
                t, distance(a, b), distance(a, base), true_sep
            ):
                rows.append(
                    dict(
                        method=method,
                        h=h,
                        delta=delta,
                        t=time,
                        separation=d,
                        baseline_error=num,
                        reference_1e6=ref,
                    )
                )
    save("sensitivity", rows)


if __name__ == "__main__":
    main()
