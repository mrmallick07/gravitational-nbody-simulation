from nbody.poisson import radial, plummer, cartesian
import numpy as np


def test_spherical():
    errors = []
    for n in [256, 512]:
        r, p, g = radial(n)
        _, phi, a = plummer(r)
        assert p[-1] == phi[-1] and g[0] == 0
        assert (g[1:] < 0).all()
        errors.append(np.array([max(abs(p - phi)), max(abs(g - a))]))
    # A second order stencil should approach a reduction by four.
    np.testing.assert_allclose(errors[0] / errors[1], 4, rtol=0.02)


def test_cartesian():
    errors = []
    for n in [16, 32]:
        _, p, exact, trace = cartesian(n, 100)
        errors.append(np.max(abs(p - exact)))
        assert np.all(p[0] == 0)
        # This sine product is an eigenmode of the iteration matrix.
        np.testing.assert_allclose(trace[-1, 1], np.cos(np.pi / n) ** 100, rtol=1e-12)
    np.testing.assert_allclose(errors[0] / errors[1], 4, rtol=0.01)
