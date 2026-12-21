"""Errors at T=P/4. Avoid special cancellation at a complete revolution."""

from time import perf_counter
import numpy as np
from nbody import AU_G, integrate
from nbody.integrators import METHODS
from experiments.common import STATE, P, FAST, warm, save


def main():
    warm()
    rows = []
    fits = []
    for method, p in zip(METHODS, [1, 4, 2, 2]):
        group = []
        for n in (8, 16, 32, 64, 128, 256, 512, 1024):
            h = P / (4 * n)
            times = []
            for _ in range(5):
                start = perf_counter()
                s = integrate(STATE, h, n, method, AU_G, stride=n, backend=FAST)
                times.append(perf_counter() - start)
            r, v = s.relative()
            row = dict(
                method=method,
                n=n,
                h=h,
                position=np.linalg.norm(r[-1] - [0, 1]),
                velocity=np.linalg.norm(v[-1] - [-2 * np.pi / P, 0]),
                seconds=np.median(times),
                calls=s.calls,
                fit=(16 <= n <= 128 if p == 4 else 128 <= n <= 1024),
            )
            group.append(row)
        fit = [row for row in group if row["fit"]]

        def slope(key):
            return np.polyfit(
                np.log([s["h"] for s in fit]), np.log([s[key] for s in fit]), 1
            )[0]

        fits.append(
            dict(
                method=method,
                theory=p,
                position=slope("position"),
                velocity=slope("velocity"),
                first=fit[0]["n"],
                last=fit[-1]["n"],
            )
        )
        rows.extend(group)
    save("convergence", rows)
    save("orders", fits)


if __name__ == "__main__":
    main()
