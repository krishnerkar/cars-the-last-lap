"""A continuous clock measured along the centreline. The additional lap is
complete before the infield. Match velocity and position at either end."""

from tempo import *
from math import *


# Integrate cubic ease between km/h controls with exact first derivatives.
def fitrate(t0, x0, t1, x1, knots):
    t, v = zip(*knots)
    assert t[0] == t0 and t[-1] == t1
    d = sum((b - a) * (i + j) * 0.5 for a, b, i, j in zip(t, t[1:], v, v[1:]))
    mids = (x1 - x0 - d) / (t1 - t0 - (t[1] - t0 + t1 - t[-2]) * 0.5)
    v = (v[0], *(x + mids for x in v[1:-1]), v[-1])
    s = np.cumsum(
        [x0] + [(b - a) * (i + j) * 0.5 for a, b, i, j in zip(t, t[1:], v, v[1:])]
    ).tolist()

    def go(f):
        j = min(len(t) - 2, max(0, bisect_right(t, f) - 1))
        h = t[j + 1] - t[j]
        u = cl((f - t[j]) / h)
        return s[j] + h * (u * v[j] + (v[j + 1] - v[j]) * u**3 * (1.0 - 0.5 * u))

    return go


hand = 60.413
flyby = 1.5 * LAP + 35.4
entry = fitrate(
    34.05,
    royal(34.05),
    hand,
    flyby,
    [
        (34.05, rate(34.05)),
        (37.51, 67.4),
        (40.3, 86.41),
        (45, 82.3),
        (49, 82.91),
        (53.0, 87.2),
        (55.6, 83.7),
        (58.0, 80.21),
        (hand, 83.7),
    ],
)
run = fitrate(
    hand,
    flyby,
    122.4,
    royal(122.4) + LAP,
    [
        (hand, 83.7),
        (64, 89.1),
        (67, 90),
        (70.8, 85),
        (72.4, 77),
        (74.5, 82),
        (78.2, 92),
        (82.11, 94.2),
        (88, 93.0),
        (94, 86),
        (99.51, 89),
        (104.2, 91),
        (107.73, 84.9),
        (111.60, 87.3),
        (117.91, 82.3),
        (120.33, 70.32),
        (122.4, rate(122.4)),
    ],
)


def arc(t):
    if t < 34.05:
        return royal(t)
    if t < hand:
        return entry(t)
    if t <= 122.4:
        return run(t)
    return royal(t) + LAP


def tick(t):
    return (arc(t + 0.001) - arc(t - 0.001)) / 0.002


if __name__ == "__main__":
    for i in [
        34,
        37.4,
        38.25,
        40,
        42,
        44,
        46,
        48,
        50,
        53,
        55.6,
        57,
        59.45,
        60.4,
        61.5,
        62,
        64,
        67,
        71,
        73,
        75,
        79,
        91,
        102,
        106,
        109,
        114,
        119,
        120.3,
        121.9,
        122.4,
    ]:
        print(i, round(tick(i), 1), round(station(arc(i)), 2))
