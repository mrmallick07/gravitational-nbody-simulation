"""Common seed isolates the effect of the initial velocity scale."""

import numpy as np
from nbody import integrate
from nbody.initial_conditions import cluster
from nbody.diagnostics import cluster_stats, density
from experiments.common import save, FAST


def run(Q, n=100, h=0.002):
    return integrate(
        cluster(n, Q), h, round(6 / h), eps=0.05, stride=round(0.05 / h), backend=FAST
    )


def main():
    rows = []
    profiles = []
    snapshots = []
    edges = np.geomspace(0.03, 30, 22)
    for Q in [0.0, 1.0, 3.0]:
        s = run(Q)
        for t, x, v in zip(s.t, s.x, s.v):
            rows.append(dict(initial=Q, t=t, **cluster_stats(x, v, s.m, eps=0.05)))
            if t in (0, 6):
                for radius, rho in zip(
                    np.sqrt(edges[1:] * edges[:-1]), density(x, s.m, edges)
                ):
                    profiles.append(dict(initial=Q, t=t, r=radius, rho=rho))
                for a, b, c in x:
                    snapshots.append(dict(initial=Q, t=t, x=a, y=b, z=c))
    save("clusters", rows)
    save("profiles", profiles)
    save("snapshots", snapshots)


if __name__ == "__main__":
    main()
