"""Build the README comparison from the archived circular-orbit runs only."""

import csv
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
from matplotlib.ticker import FixedLocator, ScalarFormatter

ROOT = Path(__file__).resolve().parents[1]


def main():
    with (ROOT / "data/results/comparison.csv").open(newline="") as source:
        rows = [r for r in csv.DictReader(source) if int(r["n"]) == 128]
    # A single curve avoids masking identical KDK and Verlet data.
    methods = [
        ("euler", "Euler", "#C44D19", "s"),
        ("rk4", "RK4", "#0065A6", "o"),
        ("leapfrog", "Leapfrog / Velocity Verlet", "#007B64", "D"),
    ]
    fig, axes = plt.subplots(1, 2, figsize=(10.8, 4.9))
    fig.subplots_adjust(left=0.09, right=0.975, top=0.78, bottom=0.17, wspace=0.25)
    for key, label, color, marker in methods:
        data = sorted(
            (r for r in rows if r["method"] == key), key=lambda r: int(r["orbits"])
        )
        x = [int(r["orbits"]) for r in data]
        for ax, column in zip(axes, ["peak", "phase"]):
            y = np.abs([float(r[column]) for r in data])
            ax.loglog(x, y, color=color, marker=marker, label=label, lw=2.2, ms=6)
    for ax, title in zip(
        axes, ["Peak relative energy error", "Absolute phase error at endpoint [rad]"]
    ):
        ax.set_title(
            title, loc="left", fontsize=12, color="#122F44", fontweight="bold", pad=11
        )
        ax.set_xlabel("Elapsed orbital periods", labelpad=8, color="#244259")
        ax.set_xlim(0.75, 1350)
        ax.xaxis.set_major_locator(FixedLocator([1, 10, 100, 1000]))
        ax.xaxis.set_major_formatter(ScalarFormatter())
        ax.minorticks_off()
        ax.grid(which="major", color="#DBE5EB", lw=0.8)
        ax.spines[:].set_visible(False)
        ax.tick_params(length=0, pad=6, colors="#244259")
    axes[1].set_ylim(3e-7, 3e4)
    axes[0].set_ylim(1e-8, 3)
    fig.legend(
        *axes[0].get_legend_handles_labels(),
        loc="upper center",
        ncols=3,
        frameon=False,
        fontsize=11,
        bbox_to_anchor=(0.5, 0.985),
    )
    fig.savefig(ROOT / "assets/orbital-errors.png", dpi=300, facecolor="white")
    plt.close(fig)


if __name__ == "__main__":
    main()
