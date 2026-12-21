"""Common print and presentation styles for spatial and time plots."""

import matplotlib.pyplot as plt
from cycler import cycler
import numpy as np

LIGHT = [
    "#0072B2",
    "#D55E00",
    "#008565",
    "#AC4986",
    "#8B7200",
    "#5451AE",
    "#31768A",
    "#985639",
]
DARK = [
    "#68ccff",
    "#ffad65",
    "#67e1c3",
    "#ef93c2",
    "#f9df82",
    "#b2acff",
    "#94e8ef",
    "#fab197",
]


def style(dark=False):
    bg, fg = ("#091526", "#deedfd") if dark else ("white", "#172f45")
    return plt.rc_context(
        {
            "figure.facecolor": bg,
            "axes.facecolor": bg,
            "text.color": fg,
            "axes.labelcolor": fg,
            "xtick.color": fg,
            "ytick.color": fg,
            "axes.edgecolor": fg,
            "axes.prop_cycle": cycler(color=DARK if dark else LIGHT),
            "axes.spines.top": False,
            "axes.spines.right": False,
            "axes.grid": True,
            "grid.alpha": 0.2,
            "legend.frameon": False,
            "font.size": 10,
            "axes.titlesize": 11,
            "legend.fontsize": 8,
            "lines.linewidth": 1.55,
            "axes.formatter.useoffset": False,
            "axes.titleweight": "semibold",
        }
    )


def panels(rows=1, cols=2, height=3.3):
    fig, ax = plt.subplots(
        rows, cols, figsize=(9, height * rows), layout="constrained", squeeze=False
    )
    return fig, ax.ravel()


def spatial(ax, title, units="AU"):
    ax.set(xlabel=f"x [{units}]", ylabel=f"y [{units}]", title=title)
    ax.set_aspect("equal", adjustable="box")


def space3d(fig, index, xyz, title, units="AU", lines=True):
    ax = fig.add_subplot(index, projection="3d")
    for name, points in xyz:
        if lines:
            ax.plot(*points.T, label=name)
        else:
            ax.scatter(*points.T, s=10)
    ax.set(
        xlabel=f"x [{units}]", ylabel=f"y [{units}]", zlabel=f"z [{units}]", title=title
    )
    spans = np.array(
        [np.diff(lim)[0] for lim in [ax.get_xlim(), ax.get_ylim(), ax.get_zlim()]]
    )
    # Preserve spatial scale and leave room for the labels on foreshortened axes.
    for axis in (ax.xaxis, ax.yaxis, ax.zaxis):
        axis.set_major_locator(plt.MaxNLocator(4))
        axis.set_tick_params(labelsize=8, pad=1)
        axis.labelpad = 10
        axis.pane.fill = False
    ax.set_box_aspect(spans, zoom=0.84)
    return ax
