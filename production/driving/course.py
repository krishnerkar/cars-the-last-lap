"""A continuous transition between the stadium straights and its 29° turns.
Distance is measured along the white center of the bank. The wall is on the right.
Each pose uses the actual elevation of that lane. No flat oval proxy."""

from spec import *
import numpy as np
from functools import lru_cache

R = 119.3
HALF = 154.0
LAP = 4 * HALF + tau * R
N = 24576
Y_WALL = -10.0
Y_LINE = 8.91
Y_APRON = 12.63
PIT = 31.42
CURVE = pi * R
SPAN = 55.0


# Curvature is symmetric about each end of a straight. A twice-reflected ramp
# closes position and heading after exactly two half laps.
def bend(x):
    q = x - HALF
    if q < -0.5 * SPAN:
        return 0.0
    if q < 0.5 * SPAN:
        a = (q + 0.5 * SPAN) / SPAN
        return SPAN * (a**3 - 0.5 * a**4) / R
    if q >= CURVE - 0.5 * SPAN:
        return pi - bend(LAP * 0.5 - x)
    return q / R


def heading(s):
    s = s % LAP
    if s >= LAP * 0.5:
        return pi + bend(s - LAP * 0.5)
    return bend(s)


def bank(s):
    u = abs((s + LAP * 0.25) % (LAP * 0.5) - LAP * 0.25)
    return radians(5.25 + (29.7 - 5.25) * smooth(HALF - 78, HALF + 68, u))


def integrate():
    u = np.arange(N, dtype=np.float64) + 0.5
    ds = LAP / N
    a = np.array([heading(x * ds) for x in u])
    x = np.r_[0, np.cumsum(np.cos(a) * ds)]
    y = np.r_[0, np.cumsum(np.sin(a) * ds)]
    y -= y[N // 2] * 0.5
    assert abs(x[-1]) < 1e-6 and abs(y[0] - y[-1]) < 1e-6
    return tuple(zip(x.tolist(), y.tolist()))


_POINTS = integrate()
RAD = -_POINTS[0][1]


@lru_cache(8192)
def mark(s):
    u = (s % LAP) * (N / LAP)
    i = min(int(u), N - 1)
    a = u - i
    p = _POINTS[i]
    q = _POINTS[i + 1]
    return lerp(p[0], q[0], a), lerp(p[1], q[1], a), heading(s), bank(s)


def plane(y, b):
    # Outside the lane, bank eases into a C1 apron and then level turf.
    s = sin(b)
    c = cos(b)
    if y <= Y_LINE:
        return y * c, (Y_LINE - y + (Y_APRON - Y_LINE) * 0.5) * s, b
    if y >= Y_APRON:
        return y - (1.0 - c) * (Y_LINE + 0.5 * (Y_APRON - Y_LINE)), 0.0, 0.0
    v = (y - Y_LINE) / (Y_APRON - Y_LINE)
    return (
        y * c + (1 - c) * (y - Y_LINE) * 0.5 * v,
        (Y_APRON - Y_LINE) * 0.5 * (1.0 - v) ** 2 * s,
        b * (1 - v),
    )


def point(s, y=0, h=0):
    x0, y0, a, b = mark(s)
    r, z, b = plane(y, b)
    r += h * sin(b)
    return x0 - r * sin(a), y0 + r * cos(a), z + h * cos(b)


def height(s, y):
    return plane(y, bank(s))[1]


def quick(s, y, h=0):
    x, y0, a, b = mark(s)
    r, z, _ = plane(y, b)
    return x - r * sin(a), y0 + r * cos(a), z + h


def station(s):
    return ((s + 0.5 * LAP) % LAP) - 0.5 * LAP


def straights(s):
    return abs(((s + 0.25 * LAP) % (0.5 * LAP)) - 0.25 * LAP)


def curvature(s):
    return smooth(HALF - SPAN * 0.5, HALF + SPAN * 0.5, straights(s)) / R


def sines(s):
    x, y, a, b = mark(s)
    return x, y, cos(a), sin(a), b


if __name__ == "__main__":
    print("radius at apex, loop", RAD, LAP)
    for d in [0, 130, 154, LAP / 4, LAP / 2, LAP * 0.75, LAP]:
        print(d, point(d), heading(d), bank(d))
