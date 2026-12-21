"""Fixed-step integration with sparse output and an independent adaptive reference."""

from dataclasses import dataclass
import numpy as np
from scipy.integrate import solve_ivp
from .gravity import BACKENDS, validate
from .integrators import METHODS


@dataclass
class Run:
    t: np.ndarray
    x: np.ndarray
    v: np.ndarray
    m: np.ndarray
    calls: int

    def relative(self, body=1, origin=0):
        return self.x[:, body] - self.x[:, origin], self.v[:, body] - self.v[:, origin]


def checked(state, G, eps):
    x, v, m = state
    x, m = validate(x, m, G, eps)
    v = np.asarray(v, float)
    if v.shape != x.shape or not np.isfinite(v).all():
        raise ValueError("Velocity must be finite and match position shape")
    return x, v, m


def integrate(
    state, h, steps, method="leapfrog", G=1.0, eps=0.0, stride=1, backend="numpy"
):
    """Keep initial state, every stride-th frame and the final state. h may be negative."""
    x, v, m = checked(state, G, eps)
    if not (
        np.isfinite(h)
        and h != 0
        and isinstance(steps, (int, np.integer))
        and steps >= 0
        and isinstance(stride, (int, np.integer))
        and stride > 0
    ):
        raise ValueError("Invalid timestep, step count or sampling stride")
    step = METHODS[method]
    kernel = BACKENDS[backend]
    calls = 0

    def force(q):
        nonlocal calls
        calls += 1
        return kernel(q, m, float(G), float(eps))

    indices = np.r_[np.arange(0, steps, stride), steps]
    X = np.empty((len(indices), *x.shape))
    V = np.empty_like(X)
    X[0], V[0] = x, v
    k = 1
    a = None
    with np.errstate(divide="raise", invalid="raise", over="raise"):
        for i in range(1, steps + 1):
            x, v, a = step(x, v, h, force, a)
            if i == indices[k]:
                if not np.isfinite(x).all() or not np.isfinite(v).all():
                    raise FloatingPointError(f"Nonfinite state at step {i}")
                X[k], V[k] = x, v
                k += 1
    return Run(indices * h, X, V, m, calls)


def reference(state, t, G=1.0, eps=0.0):
    """DOP853 evaluated at increasing times beginning at zero."""
    x, v, m = checked(state, G, eps)
    t = np.asarray(t)
    if len(t) < 2 or t[0] != 0 or np.any(np.diff(t) <= 0):
        raise ValueError("Check times")

    def rhs(_, y):
        q, w = y.reshape(2, *x.shape)
        return np.stack([w, BACKENDS["numpy"](q, m, G, eps)]).ravel()

    sol = solve_ivp(
        rhs,
        (0, t[-1]),
        np.stack([x, v]).ravel(),
        method="DOP853",
        t_eval=t,
        rtol=2e-13,
        atol=2e-15,
    )
    if not sol.success:
        raise ArithmeticError(sol.message)
    X, V = sol.y.T.reshape(len(t), 2, *x.shape).transpose(1, 0, 2, 3)
    return Run(t, X, V, m, sol.nfev)
