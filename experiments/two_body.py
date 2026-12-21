"""Conics at a common periapsis of one AU."""

import numpy as np
from nbody import AU_G, integrate, reference
from nbody.initial_conditions import binary
from nbody.orbital_elements import elements, first_period
from experiments.common import FAST, save, two_series


def cases():
    return {
        "circle": binary(),
        "ellipse": binary(0.5),
        "near parabola": binary(0.999),
        "escape": binary(1.5),
        "binary": binary(0.2, masses=(1.0, 1.0)),
    }


def main():
    summary = []
    samples = []
    for name, state in cases().items():
        o = elements(*state, AU_G)
        duration = min(1.05 * o["period"], 4.0)
        n = int(np.ceil(duration * 2048))
        s = integrate(state, duration / n, n, G=AU_G, backend=FAST)
        r, v, d, E, L, _ = two_series(s)
        # Angular momentum gives the instantaneous areal rate. Triangles
        # independently estimate finite swept areas over each discrete step.
        area = 0.5 * (r[:-1, 0] * r[1:, 1] - r[:-1, 1] * r[1:, 0])
        exact = reference(state, [0, duration], AU_G).relative()[0][-1]
        last = elements(s.x[-1], s.v[-1], s.m, AU_G)
        summary.append(
            dict(
                case=name,
                e=o["e"],
                e_final=last["e"],
                a=o["a"],
                peri=o["peri"],
                apo=o["apo"],
                min_r=d.min(),
                max_r=d.max(),
                period=o["period"],
                measured=first_period(s.t, r),
                duration=duration,
                v0=np.linalg.norm(v[0]),
                escape=o["escape"],
                area_spread=np.ptp(area) / area.mean(),
                endpoint_error=np.linalg.norm(exact - r[-1]),
                phase_offset=np.arctan2(
                    exact[0] * r[-1, 1] - exact[1] * r[-1, 0], exact @ r[-1]
                ),
            )
        )
        for i in range(0, n, 8):
            samples.append(
                dict(
                    case=name,
                    t=s.t[i],
                    x=r[i, 0],
                    y=r[i, 1],
                    r=d[i],
                    speed=np.linalg.norm(v[i]),
                    E=E[i],
                    L=L[i],
                    area_rate=area[i] / s.t[1],
                )
            )
    save("conics", summary)
    save("orbits", samples)


if __name__ == "__main__":
    main()
