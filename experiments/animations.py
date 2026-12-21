"""Compact fixed-cadence previews from integrated coordinates, rendered with Pillow."""

import numpy as np
import matplotlib.pyplot as plt
from PIL import Image
from nbody.visualization import style, DARK, spatial
from nbody.initial_conditions import binary
from nbody import AU_G, integrate
from experiments.common import ROOT, FAST
from experiments.solar_system import run as solar
from experiments.star_cluster import run as cluster
from experiments.three_body import chaotic


def movie(name, runs, labels, limit, units="code", sun=False):
    fig, axes = plt.subplots(
        1,
        len(runs),
        figsize=(4.6 * len(runs), 4.5),
        dpi=100,
        layout="constrained",
        squeeze=False,
    )
    artists = []
    for ax, s, label in zip(axes[0], runs, labels):
        spatial(ax, label, units)
        ax.set(xlim=(-limit, limit), ylim=(-limit, limit))
        clock = ax.text(0.04, 0.94, "", transform=ax.transAxes, fontsize=9)
        x = s.x[:, :, :2].copy()
        if sun:
            x -= x[:, :1]
        stars = len(s.m) > 20
        dots = ax.scatter([], [], s=10 if stars else 32, zorder=3)
        dots.set_color([DARK[0]] if stars else ["#ffc865"] + DARK[: len(s.m) - 1])
        trails = (
            []
            if stars
            else [
                ax.plot([], [], lw=1, color=c, alpha=0.65)[0]
                for c in ["#ffc865"] + DARK[: len(s.m) - 1]
            ]
        )
        artists.append((dots, trails, clock, x))
    frames = []
    for i in np.linspace(0, len(runs[0].t) - 1, 84, dtype=int):
        for dots, trails, clock, x in artists:
            dots.set_offsets(x[i])
            for j, line in enumerate(trails):
                line.set_data(*x[max(0, i - len(x) // 4) : i + 1, j].T)
            clock.set_text(
                f"t = {runs[0].t[i]:5.2f} " + ("yr" if units == "AU" else "")
            )
        fig.canvas.draw()
        if not frames:
            fig.set_layout_engine("none")
        # One RGB palette avoids colour flicker in GIF delta frames.
        rgb = Image.fromarray(np.asarray(fig.canvas.buffer_rgba())).convert("RGB")
        if not frames:
            palette = rgb.quantize(colors=256)
        frames.append(rgb.quantize(palette=palette, dither=Image.Dither.NONE))
    frames[0].save(
        ROOT / "animations" / (name + ".gif"),
        save_all=True,
        append_images=frames[1:],
        duration=70,
        loop=0,
    )
    plt.close(fig)


def main():
    with style(True):
        movie(
            "binary",
            [
                integrate(
                    binary(0.4, masses=(1.0, 1.0)),
                    0.001,
                    1522,
                    G=AU_G,
                    stride=4,
                    backend=FAST,
                )
            ],
            ["Equal-mass binary"],
            1.45,
            "AU",
        )
        movie(
            "solar",
            [solar(1024, years=1)],
            ["Planetary motion · inner 2 AU"],
            1.9,
            "AU",
            True,
        )
        movie(
            "sensitivity",
            [chaotic("rk4", 0.001, d) for d in (0.0, 1e-6)],
            ["Baseline", "Initial shift of 10⁻⁶"],
            1.9,
        )
        movie("collapse", [cluster(0.0)], ["Cold collapse · central projection"], 3.0)


if __name__ == "__main__":
    main()
