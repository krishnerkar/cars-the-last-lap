"""The caution ends on an edit. Damaged cars are retired, and traffic is brought
back together during the omitted laps before the fuel stops."""

from tempo import *
from grid import *

CUT = 169.25
RETIRE = [33, 52, 123, 68, 35, 39, 61]
LAPPED = [45, 48, 84, 80, 51, 93, 76, 28]
TRAFFIC = [n for n in GRIDS if n not in RETIRE + LAPPED + [95, 43, 86]]
STACK = TRAFFIC + LAPPED


def ahead(t):
    return pace(t)


pace = fit(
    [
        (167, -1334),
        (169.25, -1148),
        (174, -791),
        (178, -537),
        (182, -362),
        (186, -252),
        (190, -189),
        (193, -149),
        (195, -105),
        (197, -11),
        (199, 107),
        (201, 250),
        (205, 534),
        (208, 769),
        (212, 1065),
        (215, 1202),
        (218, 1362),
        (222, 1636),
        (225, 1745),
        (230, 2074),
        (235, 2325),
        (240, 2437),
        (245, 2457),
        (245.76, 2457.43),
        (248.34, 2457.43),
        (252, 2542),
    ]
)
trailing = fit(
    [
        (167, -1420),
        (169.25, -1317),
        (175, -1093),
        (181, -913),
        (187, -777),
        (193, -626),
        (198, -466),
        (203, -276),
        (208, -48),
        (212, 118),
        (215, 206),
        (220, 434),
        (224, 554),
        (229, 802),
        (232, 929),
        (235, 1017),
        (240, 1076),
        (245, 1088),
        (245.76, 1088.25),
        (248.34, 1088.25),
        (252, 1152),
    ]
)


def recover(t, n):
    if n in RETIRE:
        return (PITLAP - 86.0 + RETIRE.index(n) * 7.8, 49.0, 0)
    if n in LAPPED:
        k = LAPPED.index(n)
        x = PITLAP + trailing(t) - 8.177 * k
        return (x, -7.256 + 0.322 * sin(0.027 * x + 0.67 * k) + 0.263 * sin(0.007 * x), 1)
    k = TRAFFIC.index(n)
    j = k // 3
    x = PITLAP + pace(t) - j * 11.12 - (k % 3) * 2.496 + 0.768 * sin(t * 0.233 + k)
    # Let a tightly spaced train recover under the tow of the two leaders.
    # The first column is staggered behind the green car. Keep the fence
    # lane open for the lapped traffic and shed the draft on the last bend.
    a = k % 3
    slot = (2, 0, 1)[a]
    blend = smooth(197.5, 216.9, t)
    st = royal(t)
    h = smooth(230.95, 239.86, t)
    wobble = 0.667 * sin(0.025 * st + 1.684 * k) + 0.415 * cos(0.019 * st + 0.39 * k)
    x2 = (
        st
        - 15.23
        - j * 9.831
        - 2.413 * slot
        + 1.362 * wobble
        - h * (24.0 + 1.551 * j + slot * 1.6)
        - 25.0 * smooth(248.37, 252.0, t)
    )
    # The outer lane breaks up first, as a couple of cars miss the tow.
    # Keep a train down the centre. New gaps open as the trailing cars catch
    # the wake and have to steer round stalled traffic in the last sector.
    depth = [
        (3.75, -0.83, 10.9),
        (8.586, 0.327, 13.67),
        (15.016, 5.31, 20.453),
        (17.361, 19.49, 26.7),
        (24.258, 20.726, 31.758),
        (32.209, 36.293, 34.82),
    ]
    energy = 0.626 + 0.374 * smooth(217.3, 228.9, t)
    x2 -= depth[j][a] * energy
    x2 -= ((1 + 0.173 * j) * 2.917) * (sin(0.0073 * st + 0.86 * k) + 0.706) * 0.439
    x = lerp(x, x2, blend)
    # The last sector is kept open for the leaders as they come past the pits.
    y = (
        (-3.211, 0.924, 5.425)[k % 3]
        + 0.519 * cos(0.037 * x + k * 1.841)
        + 0.387 * sin(0.022 * x + 0.837 * k)
    )
    # Feed the front half of the field towards the inside of the bank
    # together. Open the three lanes slightly on the back straight.
    y2 = (
        (-3.045, 0.735, 4.783)[a]
        + 0.598 * cos(0.042 * x + k * 0.847)
        + 0.236 * sin(0.0091 * x + 0.468 * k)
        + 1.281 * min(1.0, max(0.0, (bank(x) - 0.11) * 2.0))
    )
    y2 += 0.291 * sin(0.0059 * st + 0.661 * k) + 0.188 * sin(0.0123 * st + 1.72 * k)
    y2 += -0.65 if a == 0 else 0.411 if a == 2 else 0.0
    return (x, lerp(y, y2, blend), 1)
