from course import *
from bisect import bisect_right

FPS = 24
DURATION = 252.0
FRAMES = int(FPS * DURATION)
FLAG = 31.9
CRASH = 134.0
TIE = 245.0
FINAL = 8 * LAP
PITLAP = 6 * LAP


def f_at(t):
    return round(t * FPS) + 1


def t_at(frame):
    return (frame - 1.0) / FPS


def mo(f):
    return f / 60 - 100.0 - 14 / 60


def tempo(keys, ks=0.54):
    # Integrated easing with exact distance, ensuring position and speed are continuous.
    xx, yy = map(tuple, zip(*keys))
    L = len(xx)
    dx = [b - a for a, b in zip(xx, xx[1:])]
    d = np.cumsum([0] + [0.5 * h * (a + b) for a, b, h in zip(yy, yy[1:], dx)]).tolist()

    def dis(t):
        if t < xx[0]:
            return (t - xx[0]) * yy[0]
        if t >= xx[-1]:
            return d[-1] + (t - xx[-1]) * yy[-1]
        j = bisect_right(xx, t) - 1
        v = (t - xx[j]) / dx[j]
        return d[j] + dx[j] * (
            v * yy[j] + v * v * (yy[j + 1] - yy[j]) * (0.5 + ks * (v - 0.5 * v * v - 0.5))
        )

    return dis


_tv = tempo(
    [
        (23, 0),
        (FLAG, 30),
        (39, 72),
        (52, 73),
        (56, 65),
        (59, 37),
        (60.5, 28),
        (62, 48),
        (65, 69),
        (69, 75),
        (71, 62),
        (73, 42),
        (75, 63),
        (80, 75),
        (93, 75),
        (105, 74),
        (110, 73),
        (115, 69),
        (118, 62),
        (120.5, 42),
        (122, 33),
        (124.7, 25),
        (128, 36),
        (131, 48),
        (134, 53),
        (136, 37),
        (138, 19),
        (140, 15),
        (145, 12),
        (150, 16),
        (153, 10),
        (156, 5),
        (160, 7),
        (162, 36),
        (166, 78),
        (171, 85),
        (175, 77),
        (179, 44),
    ],
    0.51,
)
d0 = _tv(FLAG)
D179 = _tv(179) - d0
D134 = _tv(CRASH) - d0
finish_v = tempo(
    [
        (194, 0),
        (201, 81),
        (212, 82),
        (214, 60),
        (215.4, 38),
        (217, 68),
        (219, 79),
        (221, 71),
        (223.4, 26),
        (224.4, 58),
        (228, 77),
        (230, 75),
        (233, 57),
        (235.6, 31),
        (238, 18),
        (240, 11),
        (242, 6),
        (243, 2.64),
        (244, 1.39),
        (245, 1.135),
        (245.76, 0),
        (248.34, 0),
        (249.4, 13),
        (251.7, 49),
        (253.0, 61),
    ],
    0.7,
)
KLINE = FINAL - 2.701308
CLINE = FINAL - 2.57297
MLINE = FINAL - 4.31722
finish_norm = (KLINE - (PITLAP + 64)) / finish_v(TIE)
dtangent = fit(
    [
        (178, D179 - 47),
        (179, D179),
        (180.9, D179 + 72),
        (183.8, PITLAP + 32),
        (185.4, PITLAP + 59),
        (186.3, PITLAP + 64),
        (194, PITLAP + 64),
    ],
    True,
)


@lru_cache(512)
def royal(t):
    if t < 179:
        return _tv(t) - d0
    if t < 194:
        return dtangent(t)
    return PITLAP + 64 + finish_v(t) * finish_norm


def rate(t, fn=royal):
    return (fn(t + 0.012) - fn(t - 0.012)) / 0.024


if __name__ == "__main__":
    print("lead to pits", round(PITLAP - D179), "finish", finish_norm, "first hit", D134)
    for t in list(range(103, 137, 2)) + [
        138,
        140,
        143,
        146,
        149,
        152,
        155,
        157,
        160,
        163,
        166,
        171,
        175,
        179,
        181,
        184,
        186,
        194,
        199,
        201,
        206,
        210,
        212,
        214,
        216,
        220,
        223,
        225,
        229,
        232,
        235,
        237,
        240,
        242,
        243,
        244,
        245,
        246,
        248,
        250,
        252,
    ]:
        print(
            "%5.1f  D %6.1f S %6.1f  rate %4.1f Δ %4.1f"
            % (
                t,
                royal(t),
                station(royal(t)),
                rate(t),
                royal(t) - D134
                if t < 171
                else royal(t) - PITLAP
                if t < 217
                else royal(t) - FINAL,
            )
        )
