"""Identical circular initial states. Evaluate diagnostics BEFORE downsampling."""

from time import perf_counter
import numpy as np
from nbody import integrate, AU_G
from nbody.integrators import METHODS
from nbody.orbital_elements import phase
from experiments.common import STATE, P, FAST, warm, save, two_series


def main():
    warm()
    table = []
    curves = []
    for n in (64, 128):
        for k in (1, 10, 100, 1000):
            for method in METHODS:
                start = perf_counter()
                s = integrate(STATE, P / n, n * k, method, AU_G, backend=FAST)
                dt = perf_counter() - start
                r, v, d, E, L, mom = two_series(s)
                de = (E - E[0]) / abs(E[0])
                dl = (L - L[0]) / abs(L[0])
                dp = np.linalg.norm(mom - mom[0], axis=1) / (
                    s.m[1] * np.linalg.norm(v[0])
                )
                angles = phase(r)
                target = 2 * np.pi * s.t / P
                pos = np.linalg.norm(r[-1] - [1, 0])
                table.append(
                    dict(
                        method=method,
                        n=n,
                        orbits=k,
                        relative=de[-1],
                        absolute=abs(E[-1] - E[0]),
                        peak=max(abs(de)),
                        rms=np.sqrt(np.mean(de**2)),
                        peak_L=max(abs(dl)),
                        peak_P=max(dp),
                        position=pos,
                        phase=angles[-1] - target[-1],
                        seconds=dt,
                        calls=s.calls,
                        final_radius=d[-1],
                        became_unbound=bool(np.any(E >= 0)),
                    )
                )
                if n == 128 and k in (10, 1000):
                    # Use local min/max envelopes to preserve oscillations on long runs.
                    width = 1 if k == 10 else n // 2
                    for i in range(0, len(d), width):
                        chunk = de[i : i + width]
                        curves.append(
                            dict(
                                method=method,
                                orbits=k,
                                t=s.t[i] / P,
                                x=r[i, 0],
                                y=r[i, 1],
                                radius=d[i],
                                E=de[i],
                                low=chunk.min(),
                                high=chunk.max(),
                                L=dl[i],
                                phase=angles[i] - target[i],
                            )
                        )
    save("comparison", table)
    save("stability", curves)


if __name__ == "__main__":
    main()
