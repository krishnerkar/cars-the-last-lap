# Metres in vehicle coordinates. Nose +X, driver's left +Y, track normal +Z.
from math import *
from collections import namedtuple

Car = namedtuple(
    "Car",
    "no name length w wheelbase radius section rise end front roof title paint dark rim eyes",
)
# rise is hub centre and section is tread half-width. end and front mark the cabin sill.
K = Car(
    43,
    "The King",
    5.23,
    1.046,
    2.929,
    0.422,
    0.169,
    0.408,
    -1.489,
    0.855,
    1.451,
    "Dinoco",
    "00a6d8",
    "06659a",
    "8294b5",
    "914529",
)
C = Car(
    86,
    "Chick Hicks",
    4.836,
    1.057,
    2.794,
    0.43,
    0.169,
    0.414,
    -1.413,
    0.798,
    1.488,
    "htB",
    "34d11e",
    "1e6912",
    "f0c609",
    "81451c",
)
M = Car(
    95,
    "Lightning McQueen",
    4.586,
    1.087,
    2.757,
    0.436,
    0.177,
    0.421,
    -1.557,
    0.871,
    1.486,
    "Rust-eze",
    "dc0617",
    "890814",
    "c61416",
    "268cc7",
)
CAST = [M, C, K]


def carby(n):
    return {x.no: x for x in CAST}[n]


def cl(t):
    return max(0.0, min(t, 1.0))


def ease(t):
    t = cl(t)
    return t * t * (3.0 - 2.0 * t)


def smooth(a, b, t):
    return ease((t - a) / (b - a))


def ramp(a, b, t):
    return cl((t - a) / (b - a))


def lerp(a, b, t):
    return a + (b - a) * t


def fit(points, keep=False):
    from bisect import bisect_right

    x, y = map(tuple, zip(*points))
    n = len(x)
    slope = [(y[k + 1] - y[k]) / (x[k + 1] - x[k]) for k in range(n - 1)]
    d = (
        [slope[0] if not keep else 0]
        + [2 * a * b / (a + b) if a * b > 0 else 0 for a, b in zip(slope, slope[1:])]
        + [slope[-1] if not keep else 0]
    )

    def f(u):
        i = min(n - 2, max(bisect_right(x, u) - 1, 0))
        l = x[i + 1] - x[i]
        z = cl((u - x[i]) / l)
        return lerp(y[i], y[i + 1], ease(z)) + l * z * (1 - z) * ((1 - z) * d[i] - z * d[i + 1])

    return f
