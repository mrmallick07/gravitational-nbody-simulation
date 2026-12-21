"""Regenerate the figures from the measured tables."""

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from nbody.visualization import panels, spatial, space3d, style
from nbody.poisson import cartesian
from experiments.common import ROOT, OUT


def read(name):
    return pd.read_csv(OUT / (name + ".csv"))


def groups(name, col="case"):
    return read(name).groupby(col, sort=False)


def conics():
    fig, ax = panels(1, 2, 4)
    for name, d in groups("orbits"):
        a = ax[1 if name in ("escape", "near parabola") else 0]
        a.plot(d.x, d.y, label=name)
    for a, t in zip(ax, ["Closed relative orbits", "Four-year arcs"]):
        spatial(a, t)
        a.scatter(0, 0, c="#D99724", s=45)
        a.legend()
    yield "conics", fig
    fig, ax = panels(2, 3, 2.65)
    d = read("orbits").query("case=='ellipse'")
    for a, k, y in zip(
        ax,
        ["r", "speed", "E", "L", "area_rate", "area_rate"],
        [
            "Radius [AU]",
            "Speed [AU/yr]",
            "Energy change",
            "Angular momentum change",
            "Swept area [AU²]",
            "Areal rate change",
        ],
    ):
        if k in ["r", "speed"]:
            a.plot(d.t, d[k])
        elif a == ax[4]:
            a.plot(d.t, np.r_[0, np.cumsum(d[k].values[:-1] * np.diff(d.t))])
        else:
            a.plot(d.t, (d[k] - d[k].iloc[0]) / abs(d[k].iloc[0]))
            y += " [fraction]"
        a.set(xlabel="Time [yr]", title=y)
    yield "ellipse", fig


def stability():
    curves = read("stability")
    fig, ax = panels(2, 2, 3.3)
    for (name, d), ls in zip(
        curves.query("orbits==10").groupby("method", sort=False), ["-", "-", "-", "--"]
    ):
        ax[0].plot(d.x, d.y, ls, label=name)
        for a, k, title in zip(
            ax[1:], ["E", "L", "phase"], ["ΔE / |E₀|", "ΔL / |L₀|", "Phase error [rad]"]
        ):
            a.plot(d.t, d[k], ls)
            a.set(xlabel="Time [periods]", title=title)
            a.set_yscale("symlog", linthresh=1e-13 if k == "L" else 1e-8)
    spatial(ax[0], "Relative motion")
    ax[0].legend(ncol=2, loc="lower center", bbox_to_anchor=(0.5, 1.1))
    yield "comparison", fig
    fig, ax = panels(2, 2, 2.75)
    for a, (name, d) in zip(
        ax, curves.query("orbits==1000").groupby("method", sort=False)
    ):
        a.fill_between(d.t, d.low, d.high, alpha=0.5)
        a.plot(d.t, d.high, lw=0.8)
        a.set(xlabel="Time [periods]", ylabel="ΔE / |E₀|", title=name.capitalize())
    yield "stability", fig
    fig, ax = panels()
    for name, d in groups("comparison", "method"):
        d = d[d.n == 128]
        ax[0].loglog(d.orbits, d.seconds, "o-", label=name)
        ax[1].loglog(d.orbits, abs(d.phase), "o-")
    ax[0].set(xlabel="Periods", ylabel="Runtime [s]")
    ax[1].set(xlabel="Periods", ylabel="Absolute phase error [rad]")
    ax[0].legend()
    yield "cost", fig


def refinement():
    fig, ax = panels(2, 2, 3)
    for (name, d), ls in zip(
        groups("convergence", "method"), ["o-", "o-", "o-", "x--"]
    ):
        for a, k, xlabel, y in zip(
            ax,
            ["h", "h", "seconds", "calls"],
            ["Step [yr]", "Step [yr]", "Runtime [s]", "Force evaluations"],
            ["position", "velocity", "position", "position"],
        ):
            a.loglog(d[k], d[y], ls, label=name, ms=4)
            a.set(
                xlabel=xlabel,
                ylabel="Velocity error [AU/yr]"
                if y == "velocity"
                else "Position error [AU]",
            )
    h = np.array([0.0004, 0.006])
    for p, c in [(1, 50), (2, 300), (4, 25)]:
        ax[0].loglog(h, c * h**p, ":", color="gray")
        ax[0].text(h[-1], c * h[-1] ** p, f"  h$^{p}$")
    ax[2].legend()
    yield "convergence", fig


def solar():
    tracks = list(groups("solar_tracks", "planet"))
    fig, ax = panels(1, 3, 3.65)
    for a, lst, title in zip(
        ax,
        [tracks[:4], tracks[4:], tracks],
        ["Inner planets", "Outer planets", "Full system"],
    ):
        for name, d in lst:
            a.plot(d.x, d.y, label=name)
        spatial(a, title)
        a.scatter(0, 0, c="#D99724", s=30)
        if a != ax[2]:
            a.legend(ncol=2, loc="upper center", bbox_to_anchor=(0.5, -0.21))
    yield "solar", fig
    fig = plt.figure(figsize=(9, 4), layout="constrained")
    for i, lst in enumerate([tracks[:4], tracks[4:]]):
        a = space3d(
            fig,
            121 + i,
            [(name, d[["x", "y", "z"]].values) for name, d in lst],
            ["Inner system", "Outer system"][i],
        )
        a.set_zticks([0])
        a.set_zlabel("")
        a.set_title(["Inner system", "Outer system"][i] + " · z = 0 at ecliptic")
    yield "solar3d", fig
    fig, ax = panels()
    d = read("solar_log")
    ax[0].semilogy(d.t, d.signal, label="Jupiter contrast")
    ax[0].semilogy(d.t, d.discrepancy, label="Step refinement")
    ax[0].set(xlabel="Time [yr]", ylabel="Displacement [AU]", xlim=(0, 20))
    ax[0].legend()
    ax[1].plot(d.t, d.error)
    ax[1].set(xlabel="Time [yr]", ylabel="ΔE / |E₀|")
    yield "perturbation", fig


def triples():
    fig, ax = panels(2, 2, 3.35)
    for a, (name, d) in zip(ax, groups("triple_tracks")):
        for i in range(3):
            # Mark distinct starting points on shared tracks.
            (line,) = a.plot(
                d[f"x{i}"], d[f"y{i}"], ["-", "--", ":"][i], label=f"Body {i + 1}"
            )
            a.scatter(
                d[f"x{i}"].iloc[0], d[f"y{i}"].iloc[0], color=line.get_color(), zorder=5
            )
        spatial(a, name.capitalize(), "code")
    ax[3].legend()
    yield "triples", fig
    fig, ax = panels(1, 3)
    for name, d in groups("triple_log"):
        for a, k, title in zip(
            ax, ["com", "dE", "dL"], ["COM radius [code]", "|ΔE / E₀|", "|ΔL| [code]"]
        ):
            a.semilogy(d.t, abs(d[k]).replace(0, np.nan), label=name, lw=0.85)
            a.set(title=title, xlabel="Time [code]")
    ax[0].legend()
    yield "triple_errors", fig
    fig, ax = panels(2, 2, 2.85)
    d = read("sensitivity")
    for delta, g in d.query("method=='rk4' and h==0.001").groupby("delta"):
        ax[0].plot(g.t, g.separation, label=f"δ = {delta:g}")
        ax[1].plot(g.t, np.log10(g.separation))
    for (method, h), g in d[d.delta == 1e-6].groupby(["method", "h"]):
        ax[2].semilogy(g.t, g.separation, label=f"{method} {h:g}")
        ax[3].semilogy(g.t, g.baseline_error.replace(0, np.nan))
    ax[2].semilogy(g.t, g.reference_1e6, "--", label="DOP853")
    for a, title in zip(
        ax,
        ["Separation D", "log₁₀ D", "D for δ = 10⁻⁶", "Unperturbed distance to DOP853"],
    ):
        a.set(xlabel="Time [code]", title=title)
    ax[0].legend()
    ax[2].legend(ncol=2)
    yield "chaos", fig


def clusters():
    fig, ax = panels(2, 3, 2.8)
    for q, d in groups("clusters", "initial"):
        for a, k, title in zip(
            ax,
            ["Q", "half", "sigma", "E", "bound", "outward_unbound"],
            [
                "Virial ratio",
                "Half-mass radius [code]",
                "1D dispersion [code]",
                "ΔE / |E₀|",
                "Bound fraction",
                "Outward unbound fraction",
            ],
        ):
            y = d[k]
            if k == "E":
                y = (y - y.iloc[0]) / abs(y.iloc[0])
            a.plot(d.t, y, label=f"Q₀ = {q:g}")
            a.set(xlabel="Time [dynamical units]", title=title)
    ax[1].legend()
    yield "clusters", fig
    fig, ax = panels()
    for q, d in groups("profiles", "initial"):
        g = d[d.t == 6]
        ax[0].loglog(g.r, g.rho.replace(0, np.nan), "o-", ms=4, label=f"Q₀ = {q:g}")
    g = d[d.t == 0]
    ax[0].loglog(g.r, g.rho.replace(0, np.nan), "--", label="Initial")
    ax[0].set(xlabel="Radius [code]", ylabel="Density [code]")
    d = read("clusters").query("initial==0")
    for k in "KUE":
        ax[1].plot(d.t, d[k], label=k)
    ax[1].set(xlabel="Time [code]", ylabel="Cold cluster energy [code]")
    for a in ax:
        a.legend()
    yield "profiles", fig
    fig = plt.figure(figsize=(9, 4), layout="constrained")
    d = read("snapshots").query("initial==0")
    for t, g in d.groupby("t"):
        a = a = space3d(
            fig,
            121 + int(t > 0),
            [("", g[["x", "y", "z"]].values)],
            f"Cold cluster at t = {t:g}",
            "code",
            False,
        )
        extent = np.abs(d[["x", "y", "z"]].values).max()
        a.set(xlim=(-extent, extent), ylim=(-extent, extent), zlim=(-extent, extent))
        a.set_box_aspect([1, 1, 1], zoom=0.84)
    yield "cluster3d", fig


def benchmarks():
    fig, ax = panels(1, 3)
    for name, d in groups("performance", "backend"):
        for a, k, title in zip(
            ax,
            ["seconds", "speedup", "array_bytes"],
            ["Median time [s]", "Speedup vs Python", "Major arrays [bytes]"],
        ):
            a.loglog(d.n, d[k], "o-", label=name)
            a.set(title=title, xlabel="Bodies")
            a.set_xticks(
                [20, 50, 100, 200, 500], labels=["20", "50", "100", "200", "500"]
            )
            a.xaxis.set_minor_formatter(plt.NullFormatter())
    ax[0].legend()
    yield "performance", fig


def poisson():
    fig, ax = panels(1, 3)
    d = read("radial")
    ax[0].semilogy(d.r, d.rho)
    for a, k, z in [(ax[1], "phi", "exact"), (ax[2], "g", "analytic")]:
        a.plot(d.r, d[z], label="Analytic")
        a.plot(d.r[::35], d[k][::35], "o", ms=3, label="Grid")
        a.legend()
    for a, title in zip(
        ax, ["Density [code]", "Potential [code]", "Acceleration [code]"]
    ):
        a.set(title=title, xlabel="Radius [code]")
    yield "plummer", fig
    fig, ax = panels(1, 3)
    d = read("poisson")
    for k in ["phi", "g", "cartesian"]:
        ax[0].loglog(d.cartesian_n, d[k], "o-", label=k)
    ax[0].set_xticks([16, 32, 64, 128], labels=["16", "32", "64", "128"])
    ax[0].xaxis.set_minor_formatter(plt.NullFormatter())
    ax[0].set(xlabel="N (radial grid uses 8N)", title="Maximum error [code]")
    ax[0].legend()
    d = read("residual")
    ax[1].semilogy(d.iteration, d.residual)
    ax[1].set(xlabel="Jacobi iterations", title="Relative residual")
    _, u, exact, _ = cartesian(64)
    im = ax[2].imshow(
        abs(u - exact) * 1e4, origin="lower", extent=(0, 1, 0, 1), cmap="viridis"
    )
    ax[2].grid(False)
    ax[2].set(xlabel="x", ylabel="y", title="Absolute error × 10⁴")
    fig.colorbar(im, ax=ax[2], shrink=0.7)
    yield "poisson", fig


def main():
    for dark in (False, True):
        directory = ROOT / "figures" / ("dark" if dark else "print")
        directory.mkdir(parents=True, exist_ok=True)
        with style(dark):
            for section in [
                conics,
                stability,
                refinement,
                solar,
                triples,
                clusters,
                benchmarks,
                poisson,
            ]:
                for name, fig in section():
                    fig.savefig(directory / (name + ".png"), dpi=170 if dark else 300)
                    if not dark:
                        fig.savefig(directory / (name + ".pdf"))
                    plt.close(fig)


if __name__ == "__main__":
    main()
