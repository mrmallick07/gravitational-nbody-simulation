"""One force field per trial. Baseline is the interpreted symmetric pair loop."""

import numpy as np
from time import perf_counter
from nbody.gravity import BACKENDS, acceleration
from nbody.initial_conditions import cluster
from experiments.common import save


def main():
    data = []
    for n in [20, 50, 100, 200, 500]:
        x, _, m = cluster(n)
        for name in BACKENDS:
            a = acceleration(x, m, eps=0.05, backend=name)  # warm including JIT
            times = []
            for _ in range(5):
                t = perf_counter()
                acceleration(x, m, eps=0.05, backend=name)
                times.append(perf_counter() - t)
            median = np.median(times)
            if name == "numpy":
                ref = a
            if name == "python":
                baseline = median
            error = np.linalg.norm(a - ref) / np.linalg.norm(ref)
            if error > 1.0e-12:
                raise ArithmeticError("Backend disagreement")
            # Major arrays only: result, displacements, r² and inverse power.
            data.append(
                dict(
                    n=n,
                    backend=name,
                    seconds=median,
                    minimum=min(times),
                    maximum=max(times),
                    error=error,
                    array_bytes=8 * (3 * n + (5 * n * n if name == "numpy" else 0)),
                )
            )
        for row in data[-len(BACKENDS) :]:
            row["speedup"] = baseline / row["seconds"]
    save("performance", data)


if __name__ == "__main__":
    main()
