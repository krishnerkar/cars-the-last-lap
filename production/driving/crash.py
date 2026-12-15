"""Bake the incident onto the local bank plane, one substep per 1/4 metre.
A choreographed pair of flying cars and the near misses are kinematic. Elsewhere
Chipmunk solves impacts between rounded hulls with tire grip changing on onset of yaw."""

from block import *

# Solve the incident on its original clock, before the added lap and time remap.
from block import oldline as line
import pymunk as pm
import random
from time import time

Dt = 0.25
V0 = 69.0
FALL = 9.806
random.seed(81)


def buildpath(n, points):
    a, b, _, _ = lines[n]
    m = line(134, n)
    fields = [(0, m.d - D134, m.y, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0)]
    for q in points:
        fields.append(q + (0.0,) * (9 - len(q)))
    f = tuple(fit([(x[0], x[i]) for x in fields], True) for i in range(1, 9))

    # Blend in the velocity from just before the spin.
    def raw(d):
        if d < 0:
            return (a, b, 0, 0, 0, 0, 0, 0)
        x = [v(d) for v in f]
        base = smooth(0, 20, d)
        x[0] = lerp(fields[0][1] + d, x[0], base)
        x[1] = lerp(fields[0][2], x[1], base)
        return tuple(x)

    return raw


# Yaw, roll, pitch in radians about the actual centre of mass; height is
# measured from the rotated envelope contact patch to the bank.
marks = {
    33: [
        (21, 14.46, -5.92, 0.155, 0, 0.016, 0, -0.35, 0.68),
        (39, 31.32, -8.49, 0.127, -0.081, 0.1, 0, -0.419, 1.0),
        (46, 37.36, -7.68, 0.544, -0.262, 0.128, 0.328, 0.24, 1),
        (57, 45.21, -5.17, 0.959, -0.412, 0.439, 1.004, 0.42, 1.0),
        (68, 50.13, -2.48, 1.15, -0.455, 1.21, 1.182, 0.31, 1.0),
        (79, 54.21, 0.61, 1.354, -0.149, 1.71, 0.158, 0.25, 1.0),
        (91, 58.866, 4.31, 1.685, 0.074, 2.791, 0.221, -0.39, 1.0),
        (109, 65.246, 8.39, 2.146, 0.213, 3.338, 0, -0.17, 0.81),
        (121, 68.554, 10.9, 2.88, 0.06, 3.28, 0.151, 0, 0.43),
        (146, 72.194, 13.557, 3.068, 0, pi),
        (178, 74.33, 14.412, 3.163, 0, pi),
    ],
    # Purple N2O and the green Vitoline runner slide across the camera line.
    68: [
        (42, -2.33, -1.13, -0.062),
        (82, 33.57, -0.42, 0.099, 0, 0, 0, 0, 0.31),
        (132, 69.41, 6.32, 0.521, 0.04, 0.052, 0.016, -0.219, 0.983),
        (163, 83.51, 9.212, 0.926, 0, 0, 0, -0.27, 0.94),
        (184, 89.22, 9.402, 1.718, 0, 0, 0, -0.28, 0.962),
        (211, 94.32, 7.83, 2.733, 0, 0, 0, 0.226, 0.79),
        (227, 95.24, 7.31, 3.811, 0, 0, 0, 0.18, 0.61),
        (257, 96.33, 6.87, 4.563, 0, 0, 0, 0.11, 0.231),
        (296, 96.72, 6.643, 4.734),
    ],
    61: [
        (39, -23.863, 4.462),
        (76, 11.224, 0.53, -0.13, 0, 0, 0, 0.22, 0.39),
        (115, 39.035, 0.64, -0.687, 0, 0, 0, 0.31, 0.953),
        (145, 56.212, 0.328, -1.66, 0.031, 0.024, 0, 0.23, 0.87),
        (172, 64.237, -5.27, -2.197, 0.03, 0, 0, -0.07, 0.97),
        (191, 72.88, -7.684, -3.245, 0, 0, 0, -0.25, 0.74),
        (220, 78.012, -6.78, -4.14, 0, 0, 0, -0.31, 0.57),
        (260, 81.72, -5.78, -4.588),
    ],
    # Two cars turn nose on to the on-board camera then move in opposite directions.
    35: [
        (69, -4.0, 3.482),
        (116, 39.96, 4.116, 0.084, 0, 0.009, 0, 0.04, 0.43),
        (170, 84.3, 4.917, -0.382, 0.018, 0.016, 0, 0.12, 0.751),
        (195, 101.657, 4.545, -0.818, 0, 0, 0, 0.21, 0.83),
        (221, 116.84, 4.4, -2.069, 0, 0, 0, 0.21, 0.92),
        (237, 124.08, 5.621, -2.726, 0, 0, 0, 0.27, 0.91),
        (252, 130.76, 7.364, -3.52, 0, 0, 0, 0.15, 0.88),
        (272, 138.99, 10.183, -4.638, 0, 0, 0, 0.12, 0.63),
        (314, 148.24, 12.1, -5.11),
    ],
    39: [
        (81, -0.82, -6.8),
        (138, 51.8, -7.457, 0.038, 0, 0.012, 0, -0.09, 0.23),
        (189, 95.187, -4.76, 0.24, 0, 0, 0, -0.214, 0.67),
        (221, 116.76, -3.187, 0.796, 0, 0, 0, -0.22, 0.962),
        (243, 128.73, -2.816, 1.678, 0.009, 0.012, 0, -0.38, 0.91),
        (261, 135.624, -3.55, 2.672, 0, 0, 0, -0.11, 0.86),
        (283, 143.437, -6.161, 3.925, 0, 0, 0, 0.01, 0.81),
        (318, 150.913, -7.397, 5.241),
        (357, 153.67, -7.672, 5.803),
    ],
    # 52 barrel rolls over No Stall. Their combined silhouette is the obstacle cleared by 95.
    52: [
        (53, 1.22, -2.631),
        (88, 35.56, -3.974, -0.058),
        (109, 55.863, -3.122, 0.052, 0, -0.01, 0, -0.03, 0.13),
        (207, 147.57, 1.517, -0.017),
        (270, 201.964, 0.426, -0.021, 0, 0, 0, 0.096, 0.18),
        (302, 226.322, 0.255, 0.018, 0, 0.024, 0, -0.32, 0.66),
        (324, 240.89, 0.827, 0.255, 0.236, -0.11, 0.174, -0.276, 0.98),
        (336, 247.274, 1.453, 0.922, 1.071, -0.181, 1.467, -0.195, 1.0),
        (345, 251.18, 2.157, 1.346, 1.727, -0.076, 2.071, -0.3, 1.0),
        (359, 255.92, 2.317, 1.954, 2.677, 0.052, 1.667, -0.244, 0.85),
        (369, 258.36, 1.97, 2.426, 3.11, 0.012, 1.443, -0.112, 0.57),
        (378, 259.23, 1.795, 2.57, 3.168, 0.11, 1.487, 0, 0.32),
        (387, 260.147, 1.751, 2.661, 3.103, 0.079, 1.414, 0, 0.21),
        (398, 261.44, 3.823, 2.798, 3.31, 0.183, 1.441, 0, 0.32),
        (417, 263.05, 6.325, 3.03, 3.853, 0.179, 0.175, 0, 0.53),
        (433, 264.129, 7.29, 3.765, 3.18, 0.083, 0.032),
        (455, 264.242, 7.867, 3.933, pi, 0, 0),
    ],
    123: [
        (57, -25.24, -1.058),
        (107, 23.81, -2.181),
        (136, 52.01, -3.631, -0.04),
        (170, 84.41, -2.737, 0.041, 0, 0.003, 0, 0, 0.46),
        (242, 152.719, 0.126, -0.056),
        (301, 208.95, 1.248, 0.015),
        (324, 230.788, 0.862, -0.073, 0, 0.013, 0, 0.156, 0.287),
        (342, 245.19, 0.431, 0.042, 0.012, 0.014, 0, -0.14, 0.7),
        (356, 252.776, 0.016, 0.254, 0.039, 0.023, 0, -0.346, 0.974),
        (367, 256.73, 0.722, 0.623, 0.103, 0.05, 0.065, -0.3, 0.972),
        (379, 259.039, 1.154, 0.797, 0.011, -0.014, 0, 0.26, 0.94),
        (389, 259.862, 1.265, 0.837, 0.078, -0.017, 0, 0.15, 0.73),
        (415, 260.83, 1.215, 0.917, 0.0, 0, 0.0, 0.113, 0.31),
        (443, 261.22, 1.114, 0.973),
    ],
}
paths = {n: buildpath(n, q) for n, q in marks.items()}
ns = list(lines)
# Hero drivers are constrained so a change of camera never changes a collision.
inverse_x = np.linspace(134.0, 175.0, 4921)
inverse = np.array([royal(t) - D134 for t in inverse_x])


def guided(v, n):
    if n in paths:
        return paths[n](v)
    t = float(np.interp(v, inverse, inverse_x))
    u = line(t, n)
    return (u.d - D134, *u[1:])


def bounce(v):
    return max(0.0, 1.0 - abs(v - 0.5) * 2)


def bake():
    space = pm.Space(threaded=False)
    space.iterations = 24
    space.damping = 1.0
    space.gravity = (0, 0)
    space.collision_slop = 0.013
    space.collision_bias = pow(0.911, 60.0)
    speed = V0
    dt = Dt / V0
    rails = []
    for yy in (-10.127, 15.975):
        line0 = pm.Segment(space.static_body, (-240, yy), (1580, yy), 0.148)
        line0.elasticity = 0.36
        line0.friction = 0.312
        space.add(line0)
        rails.append(line0)
    bodies = {}
    shapes = {}
    index = {}
    ang = {}
    jolts = {}
    acc = {}
    contacts = []
    controlled = [43, 86, 95] + list(paths)
    for n in controlled + [k for k in ns if k not in paths]:
        c = allcars[n]
        m = 1475.0 + n * 0.74
        dims = (
            (c.length + 0.079, 2 * c.w + 0.083) if n != 95 else (c.length + 0.354, 2 * c.w + 0.32)
        )
        if n in controlled:
            b = pm.Body(body_type=pm.Body.KINEMATIC)
            u = guided(0.0, n)
            b.position = u[:2]
            b.angle = u[2]
        else:
            b = pm.Body(m, pm.moment_for_box(m, dims))
            u = line(134.0, n)
            b.position = (u.d - D134, u.y)
            b.angle = ang0 = angwrap(u.yaw)
            b.velocity = (speed, 0.0)
        sh = pm.Poly.create_box(b, (dims[0] - 0.26, dims[1] - 0.26), 0.19)
        sh.friction = 0.342
        sh.elasticity = 0.281
        space.add(b, sh)
        index[b] = n
        bodies[n] = b
        shapes[n] = sh
        jolts[n] = []
        ang[n] = 0.0
        acc[n] = 0.0

    def on_hit(arb, space, data):
        if arb.total_impulse.length < 1200:
            return
        one, two = arb.shapes
        n1 = index.get(one.body, -1)
        n2 = index.get(two.body, -1)
        force = min(1.6, arb.total_impulse.length / 14952)
        for n in [n1, n2]:
            if n in bodies and n not in controlled:
                if not jolts[n] or v - jolts[n][-1][0] > 0.99:
                    jolts[n].append((v, force))
                ang[n] = min(1.5, ang[n] + force * 0.74)
        if force > 0.34:
            contacts.append([v, n1, n2, force, *arb.contact_point_set.points[0].point_a])

    space.add_default_collision_handler().post_solve = on_hit
    result = []
    for j in range(4 * 950 + 1):
        v = j * Dt
        tick = v / speed
        for n in controlled:
            a = guided(v, n)
            q = guided(v + Dt, n)
            b = bodies[n]
            b.position = a[:2]
            b.angle = a[2]
            b.velocity = ((q[0] - a[0]) / dt, (q[1] - a[1]) / dt)
            b.angular_velocity = (q[2] - a[2]) / dt
            shapes[n].sensor = bool(a[5] > 1.26)
        frame = []
        protect = guided(v, 95)
        for n in ns:
            if n in paths:
                frame.append(guided(v, n))
                continue
            b = bodies[n]
            x, y = b.position
            vel = b.velocity
            forward = pm.Vec2d(cos(b.angle), sin(b.angle))
            left = forward.rotated(pi / 2)
            speed0 = vel.length
            vx = vel.dot(forward)
            vy = vel.dot(left)
            # Firm cornering on entry. Trap braking and damaged tires reduce longitudinal grip.
            tripped = jolts[n]
            braking = smooth(63 + (n * 13) % 59, 102 + (n * 13) % 59, v)
            sigma = min(1.0, ang[n] + abs(vy) * 0.132)
            decel = braking * (9.9 + (n * 17) % 7 * 0.51)
            if tripped:
                decel = 13.1 + min(len(tripped), 4) * 1.96
            if x > 285:
                decel += 6.1
            grip = max(-9.1, min(9.1, -vy * (4.1 - 1.97 * sigma)))
            if speed0 > 0:
                new = vel - (vel.normalized() * min(speed0, decel * dt))
                new += left * (grip * dt)
                if -8 < y < 8 and tripped:
                    new += pm.Vec2d(0, sin(bank(D134 + x)) * 2.7 * dt * min(1, speed0 / 6))
                if speed0 < 0.218 and braking > 0.05:
                    new = pm.Vec2d(0, 0)
                b.velocity = new
            b.angular_velocity = clamp(
                -4.96, 4.96, b.angular_velocity * (1.0 - dt * (1.28 + 0.73 * braking))
            )
            if abs(b.angular_velocity) < 0.005:
                b.angular_velocity = 0
            # Drivers in the second wave react to the remaining escape corridor.
            # An opposing steer in the first .45s of a slide keeps it open for #95.
            ahead = x - protect[0]
            if 4.0 < ahead < 48 and v < 388 and x < 304:
                future = guided(v + ahead, 95)
                span = 3.322 + 0.781 * abs(sin(b.angle))
                margin = y - future[1]
                if abs(margin) < span and future[5] < 1.35:
                    sign = copysign(1, margin)
                    thrust = min(1.0, max(0, (span - abs(margin)) * 0.728))
                    vy = clamp(-22.0, 22.0, vy + sign * thrust * dt * 39.5)
                    b.velocity = (
                        b.velocity.x,
                        lerp(
                            b.velocity.y,
                            sign
                            * min(20.0, 0.86 * (span - abs(margin) + 0.45) * V0 / max(6, ahead)),
                            0.067 * thrust,
                        ),
                    )
            score = 0.0
            rol = 0.0
            pit = 0.012 * braking * min(1, speed0 / 14)
            h = 0.0
            if tripped:
                for start, force in tripped[-4:]:
                    s0 = (v - start) / 21
                    if s0 < 2:
                        wave = force * exp(-s0 * 2.5) * sin(s0 * 6.2)
                        h += 0.13 * abs(wave)
                        rol += 0.09 * wave * (-1 if n % 2 else 1)
                        pit += 0.061 * wave
                    score = max(score, force * max(0, 1.0 - s0 / 2.5))
            frame.append(
                (
                    x,
                    y,
                    b.angle,
                    rol,
                    pit,
                    h,
                    clamp(-0.36, 0.36, -vy * 0.029),
                    clamp(
                        0,
                        1,
                        (0.66 * braking + 0.69 * sigma + 0.21 * score) * min(1, speed0 / 12.0),
                    ),
                )
            )
        if j % 2 == 0:
            result.append(frame)
        space.step(dt)
    result = np.array(result, dtype="f")
    print("IMPULSES", len(contacts), "cars hit", sum(bool(v) for v in jolts.values()))
    for n, z in zip(ns, result[-1]):
        print("%3d  %6.1f/%+5.1f  %2d hits" % (n, z[0], z[1], len(jolts[n])))
    np.savez_compressed(
        P / "edit" / "incident-test.npz",
        numbers=np.array(ns),
        samples=result,
        contacts=np.array(contacts),
    )


def clamp(a, b, v):
    return max(a, min(b, v))


def angwrap(v):
    return (v + pi) % tau - pi


if __name__ == "__main__":
    bake()
