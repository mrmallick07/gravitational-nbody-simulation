"""One step of x'=v, v'=a(x). Cache endpoint accelerations only for KDK/Verlet."""


def euler(x, v, h, force, a=None):
    return x + h * v, v + h * force(x), None


def rk4(x, v, h, force, a=None):
    k1 = v
    b1 = force(x)
    k2 = v + h * b1 / 2
    b2 = force(x + h * k1 / 2)
    k3 = v + h * b2 / 2
    b3 = force(x + h * k2 / 2)
    k4 = v + h * b3
    b4 = force(x + h * k3)
    return (
        x + h * (k1 + 2 * k2 + 2 * k3 + k4) / 6,
        v + h * (b1 + 2 * b2 + 2 * b3 + b4) / 6,
        None,
    )


def leapfrog(x, v, h, force, a=None):
    if a is None:
        a = force(x)
    half = v + h * a / 2
    x = x + h * half
    b = force(x)
    return x, half + h * b / 2, b


def verlet(x, v, h, force, a=None):
    if a is None:
        a = force(x)
    x = x + h * v + (0.5 * h * h) * a
    b = force(x)
    return x, v + 0.5 * h * (a + b), b


METHODS = {f.__name__: f for f in (euler, rk4, leapfrog, verlet)}
