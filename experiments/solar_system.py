"""A mutually interacting approximate J2000 model and matched Jupiter control."""

import numpy as np
from nbody import integrate, AU_G
from nbody.initial_conditions import solar, planets
from nbody.diagnostics import energy
from nbody.orbital_elements import first_period
from experiments.common import FAST, save


def run(n, jupiter=True, years=170):
    # Sample every 1/256 yr regardless of step size.
    return integrate(
        solar(jupiter=jupiter),
        1 / n,
        n * years,
        "rk4",
        AU_G,
        stride=n // 256,
        backend=FAST,
    )


def main():
    runs = [run(n) for n in (1024, 2048, 4096)]
    s = runs[-1]
    # Earth's initial heliocentric state is identical under both choices of COM.
    signals = []
    for n, model in zip([2048, 4096], runs[1:]):
        control = run(n, False, 20)
        signals.append(model.relative(3)[0][: len(control.t)] - control.relative(3)[0])
    rows = []
    samples = []
    for j, row in enumerate(planets(), 1):
        r = [a.relative(j)[0] for a in runs]
        P = np.sqrt(row["a"] ** 3 / (1 + s.m[j]))
        rows.append(
            dict(
                planet=row["name"],
                kepler=P,
                measured=first_period(s.t, r[-1]),
                coarse=np.linalg.norm(r[0][-1] - r[1][-1]),
                fine=np.linalg.norm(r[1][-1] - r[2][-1]),
            )
        )
        # Store about one revolution for each planet.
        for t, (x, y, z) in zip(s.t[:: max(1, int(P))], r[-1][:: max(1, int(P))]):
            samples.append(dict(planet=row["name"], t=t, x=x, y=y, z=z))
            if t > P * 1.01:
                break
    log = []
    E0 = energy(s.x[0], s.v[0], s.m, AU_G)
    for i in range(0, len(s.t), 16):
        E = energy(s.x[i], s.v[i], s.m, AU_G)
        log.append(
            dict(
                t=s.t[i],
                error=(E - E0) / abs(E0),
                signal=np.linalg.norm(signals[1][i]) if i < len(control.t) else np.nan,
                discrepancy=np.linalg.norm(signals[1][i] - signals[0][i])
                if i < len(control.t)
                else np.nan,
            )
        )
    save("planets", rows)
    save("solar_tracks", samples)
    save("solar_log", log)


if __name__ == "__main__":
    main()
