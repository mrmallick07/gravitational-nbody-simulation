"""Integration of the public components, including the browser's server functions."""

import numpy as np
import pytest
from numpy.testing import assert_allclose as close
from app.server import preset, evolve
from nbody.initial_conditions import triple, binary, cluster
from nbody.gravity import acceleration
from nbody.orbital_elements import elements, first_period
from nbody import AU_G, integrate


@pytest.mark.parametrize(
    "name",
    ["circle", "ellipse", "binary", "solar", "eight", "chaos", "cluster", "custom"],
)
def test_batching(name):
    p = dict(**preset(name, 10), steps=6, method="leapfrog")
    full = evolve(p)
    half = evolve(dict(p, steps=3))
    other = evolve(dict(p, steps=3, x=half["x"], v=half["v"]))
    # Recomputing an acceleration at the identical point is deterministic.
    np.testing.assert_array_equal(full["x"], other["x"])
    np.testing.assert_array_equal(full["v"], other["v"])


def test_three_body_geometry():
    x, _, m = triple("triangle")
    close(acceleration(x, m), -3 * x, atol=3e-15, rtol=0)
    # Rounded initial coordinates limit closure even with very small RK4 steps.
    s = integrate(triple(), 6.32591398 / 4096, 4096, "rk4", stride=4096)
    close(s.x[-1], s.x[0], atol=1e-7, rtol=0)


def test_classification():
    for e in [0.0, 0.7, 1.0, 1.2]:
        o = elements(*binary(e), AU_G)
        close(o["e"], e, atol=2e-15)
        assert np.isfinite(o["period"]) == (e < 1)
    with pytest.raises(ValueError):
        elements(*triple())
    t = np.linspace(0, 7, 100)
    close(first_period(t, np.c_[np.cos(t), -np.sin(t)]), 2 * np.pi, rtol=1e-15)


@pytest.mark.parametrize("n", [50, 100, 200, 500])
def test_large_system_storage(n):
    s = integrate(cluster(n), 0.001, 4, eps=0.05, stride=3)
    assert s.x.shape == (3, n, 3)
    assert np.isfinite(s.v).all()


def test_invalid_input():
    with pytest.raises(ValueError):
        integrate(binary(), 0.1, 1, eps=-1.0)
    with pytest.raises(ValueError):
        integrate(binary(), 0.0, 1)
    with pytest.raises(ValueError):
        acceleration([[0, 0]], [-1.0])
