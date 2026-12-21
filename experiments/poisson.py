import numpy as np
from nbody.poisson import radial, plummer, cartesian
from experiments.common import save


def main():
    rows = []
    for n in [16, 32, 64, 128]:
        r, phi, g = radial(n * 8)
        rho, p, a = plummer(r)
        grid, u, exact, trace = cartesian(n, 3000 if n == 32 else 0)
        if n == 32:
            save("residual", [dict(iteration=k, residual=v) for k, v in trace])
        rows.append(
            dict(
                radial_n=n * 8,
                cartesian_n=n,
                phi=max(abs(phi - p)),
                g=max(abs(g - a)),
                cartesian=np.max(abs(u - exact)),
            )
        )
    save("poisson", rows)
    save(
        "radial",
        [
            dict(r=x, rho=d, phi=y, exact=z, g=f, analytic=b)
            for x, d, y, z, f, b in zip(r, rho, phi, p, g, a)
        ],
    )


if __name__ == "__main__":
    main()
