"""Roundoff tests use O(10–1000) ulps on unit scales. Orbit budgets are O(h^p)."""

import numpy as np
import pytest
from numpy.testing import assert_allclose as close
from nbody import integrate, reference, AU_G
from nbody.gravity import acceleration, potential, BACKENDS
from nbody.initial_conditions import binary, triple, cluster, solar, planets
from nbody.diagnostics import energy, angular, centre, momentum, virial
from nbody.orbital_elements import elements, first_period


@pytest.mark.parametrize("backend", BACKENDS)
def test_pair(backend):
    x = np.array([[0.0, 0.0], [0.0, 2.0]])
    m = np.array([2.0, 3.0])
    a = acceleration(x, m, backend=backend)
    close(a, [[0, 0.75], [0, -0.5]], rtol=1e-15)
    close(m @ a, 0, atol=2e-15)
    with pytest.raises(ValueError):
        acceleration(x * 0, m, backend=backend)
    close(acceleration(x * 0, m, eps=0.1, backend=backend), 0)
    close(potential(x * 0, m, eps=0.1), -60)
    with pytest.raises(ValueError):
        potential(x * 0, m)


def test_gradient_and_virial():
    x, v, m = triple()
    a = acceleration(x, m, eps=0.3)
    dx = np.zeros_like(x)
    dx[0, 0] = 1e-5  # balance central difference truncation against cancellation
    close(
        a[0, 0],
        (potential(x - dx, m, eps=0.3) - potential(x + dx, m, eps=0.3)) / 2e-5,
        rtol=1e-9,
    )
    close(virial(x, v, m, eps=0.3), np.sum(v * v) / -np.sum(x * a), rtol=1e-14)


@pytest.mark.parametrize("method", ["rk4", "euler", "leapfrog", "verlet"])
def test_free_motion(method):
    s = integrate(([[1, 2, 3]], [[1, -2, 3]], [5]), 0.1, 10, method, stride=3)
    close(s.t, [0, 0.3, 0.6, 0.9, 1])
    close(s.x[-1], [[2, 0, 6]], atol=2e-15)
    assert s.calls == dict(rk4=40, euler=10, leapfrog=11, verlet=11)[method]


def test_binary():
    x, v, m = binary()
    speed = np.linalg.norm(v[1] - v[0])
    close(speed**2, AU_G * m.sum(), rtol=1e-15)
    close(energy(x, v, m, AU_G), -AU_G * np.prod(m) / 2, rtol=2e-15)
    P = 1 / np.sqrt(m.sum())
    s = integrate((x, v, m), P / 1024, 1030, G=AU_G)
    close(first_period(s.t, s.relative()[0]), P, rtol=2e-5)
    close(reference((x, v, m), [0, P], AU_G).x[-1], x, atol=2e-11)


@pytest.mark.parametrize("method", ["leapfrog", "verlet"])
def test_conservation(method):
    x, v, m = triple()
    s = integrate((x, v, m), 0.002, 1000, method)
    q, w = s.x[-1], s.v[-1]
    close(centre(q, m), 0, atol=5e-14)
    close(momentum(w, m), 0, atol=5e-14)
    close(angular(q, w, m), angular(x, v, m), atol=5e-14)
    b = integrate((q, w, m), -0.002, 1000, method)
    close(b.x[-1], x, atol=5e-13)
    close(b.v[-1], v, atol=5e-13)


def test_equivalent_maps():
    a, b = [
        integrate(binary(0.4), 0.001, 1000, k, AU_G) for k in ("leapfrog", "verlet")
    ]
    close(a.x, b.x, rtol=0, atol=2e-13)
    close(a.v, b.v, rtol=0, atol=1e-12)


@pytest.mark.parametrize(
    "method,p", [("leapfrog", 2), ("verlet", 2), ("rk4", 4), ("euler", 1)]
)
def test_local_orbit_refinement(method, p):
    state = binary()
    T = 0.25 / np.sqrt(state[2].sum())
    errors = []
    for n in (128, 256):
        s = integrate(state, T / n, n, method, AU_G)
        errors.append(np.linalg.norm(s.relative()[0][-1] - [0, 1]))
    assert abs(np.log2(errors[0] / errors[1]) - p) < 0.1


@pytest.mark.parametrize("profile", ["uniform", "plummer"])
def test_cluster(profile):
    a = cluster(50, 0.6, profile=profile, spread=0.4)
    b = cluster(50, 0.6, profile=profile, spread=0.4)
    for x, y in zip(a, b):
        np.testing.assert_array_equal(x, y)
    close(virial(*a, eps=0.05), 0.6, rtol=2e-15)


def test_planet_rotation():
    x, v, m = solar()
    for i, row in enumerate(planets(), 1):
        orb = elements(x[[0, i]], v[[0, i]], m[[0, i]], AU_G)
        # Compare a in units of the input axis (0.39 to 30 AU).
        close(orb["a"] / row["a"], 1, rtol=12 * np.finfo(float).eps)
        close(orb["e"], row["e"], atol=12 * np.finfo(float).eps, rtol=0)
