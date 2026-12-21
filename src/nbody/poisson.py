"""Potential boundary-value problems. No particle forces are used here."""

import numpy as np
from scipy.linalg import solve_banded
from scipy.sparse import diags, kronsum
from scipy.sparse.linalg import spsolve


def plummer(r, M=1.0, a=1.0, G=1.0):
    b = r**2 + a * a
    return (
        3 * M * a * a / (4 * np.pi * b**2.5),
        -G * M / np.sqrt(b),
        -G * M * r / b**1.5,
    )


def radial(n, R=10.0, M=1.0, a=1.0, G=1.0):
    """Solve spherical Poisson on n intervals including r=0 and r=R."""
    if n < 2 or min(R, M, a, G) <= 0:
        raise ValueError("Invalid grid or physical scale")
    r = np.linspace(0, R, n + 1)
    h = R / n
    rho, exact, _ = plummer(r, M, a, G)
    rhs = 4 * np.pi * G * rho * h * h
    # Store the upper, main and lower diagonals in LAPACK band form.
    A = np.zeros((3, n + 1))
    i = np.arange(1, n)
    A[0, i + 1] = 1 + 1 / i
    A[1, i] = -2
    A[2, i - 1] = 1 - 1 / i
    A[1, 0], A[0, 1] = -6, 6  # radial Laplacian at origin = 3 Phi''(0)
    A[1, -1], rhs[-1] = 1, exact[-1]
    phi = solve_banded((1, 1), A, rhs)
    g = -np.gradient(phi, h, edge_order=2)
    g[0] = 0
    return r, phi, g


def cartesian(n, iterations=0):
    """Unit square, zero Dirichlet data. Sparse direct solve plus optional Jacobi trace."""
    if n < 3 or iterations < 0:
        raise ValueError("Invalid grid")
    grid = np.linspace(0, 1, n + 1)
    x, y = np.meshgrid(grid, grid)
    exact = -np.sin(np.pi * x) * np.sin(np.pi * y)
    exact[[0, -1], :] = exact[:, [0, -1]] = 0
    rhs = (-2 * np.pi**2 * exact[1:-1, 1:-1]).ravel()
    D = diags([1.0, -2.0, 1.0], [-1, 0, 1], shape=(n - 1, n - 1)) * n**2
    A = kronsum(D, D, format="csr")
    phi = np.zeros_like(exact)
    phi[1:-1, 1:-1] = spsolve(A, rhs).reshape(n - 1, n - 1)
    u = np.zeros_like(rhs)
    trace = []
    for k in range(iterations + 1):
        residual = rhs - A @ u
        if k % 10 == 0 or k == iterations:
            trace.append((k, np.linalg.norm(residual) / np.linalg.norm(rhs)))
        u -= residual / (4 * n * n)
    return grid, phi, exact, np.asarray(trace)
