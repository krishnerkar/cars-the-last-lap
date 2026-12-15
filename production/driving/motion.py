"""Sample track positions, solve mechanical poses at subframes, and export the
shared solver cache. Quaternions are scalar-first. All wheel turns are unwrapped."""

from block import *
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from time import perf_counter
from scipy.ndimage import gaussian_filter1d


def unflip(q):
    a = q.as_quat()[:, [3, 0, 1, 2]]
    a[1:] *= np.cumprod(np.where(np.sum(a[1:] * a[:-1], 1) < 0, -1, 1))[:, None]
    return a


def normalize(u):
    return u / np.maximum(0.000001, np.sqrt(np.sum(u * u, 1)))[:, None]


def ramps(t, a, b):
    x = np.clip((t - a) / (b - a), 0, 1)
    return x * x * (3.0 - 2 * x)


def window(t, a, b, c, d):
    return ramps(t, a, b) * (1.0 - ramps(t, c, d))


def envelope(rot):
    # Wheel wells, the four tread shoulders, roof edges and wing. A rolling chassis
    # pivots about its contact polygon even if it tumbles onto the roof.
    def cloud(x, y, z):
        return [(i * x, j * y, z) for i in [-1, 1] for j in [-1, 1]]

    pts = np.array(
        cloud(2.245, 0.89, 0.21)
        + cloud(2.32, 0.76, 0.698)
        + cloud(1.38, 1.124, 0.006)
        + cloud(1.69, 1.066, 0.79)
        + cloud(0.71, 0.763, 1.474)
        + cloud(1.42, 0.924, 1.012)
        + [(-2.31, -0.98, 1.145), (-2.31, 0.98, 1.145)]
    )
    mat = rot.as_matrix()
    return -np.min(mat[:, 2, :] @ pts.T, 1)


def differentiate(u, times):
    d = np.gradient(u, times)
    return np.where(abs(d) > 200, 0, d)


def solve(n, frame):
    c = allcars[n]
    hero = n in (95, 43, 86)
    nsteps = len(frame)
    t = (frame - 1.0) / FPS
    states = np.array([line(float(time), n) for time in t])
    d, y, yaw, roll, pitch, h, steer, slip = states.T
    gd = differentiate(d, t)
    gy = differentiate(y, t)
    cut = (t > CUT - 0.2) & (t < CUT + 0.2)
    if not hero:
        inds = np.flatnonzero(t < CUT)
        j = inds[-1]
        gd[j] = gd[j - 1]
        gd[j + 1] = gd[j + 2]
        gy[j] = gy[j - 1]
        gy[j + 1] = gy[j + 2]
    track = np.array([point(a, b) for a, b in zip(d, y)])
    after = np.array([point(a + 1.08, b) for a, b in zip(d, y)])
    before = np.array([point(a - 1.08, b) for a, b in zip(d, y)])
    trackx = normalize(after - before)
    L = np.array([point(a, b + 0.61) for a, b in zip(d, y)])
    trackz = normalize(np.cross(trackx, L - track))
    tracky = normalize(np.cross(trackz, trackx))
    mr = Rot.from_matrix(np.stack((trackx, tracky, trackz), 2))
    curvature0 = np.array([curvature(s) for s in d])
    ds = gd * (1.0 - curvature0 * y)
    motion = np.hypot(ds, gy)
    nominal = np.arctan2(gy, np.maximum(0.026, ds))
    nominal *= ramps(motion, 0.026, 0.34) * np.clip(1.0 - slip * 1.494, 0, 1)
    if not hero:
        nominal *= 1 - ramps(t, 133.77, 134.03) * (1 - ramps(t, CUT - 0.04, CUT + 0.02))
        if n == 63:
            nominal *= 1 - window(t, 71.83, 72.42, 75.5, 78.3)
        nominal = np.where(np.abs(nominal) > 0.793, 0, nominal)
    nominal = gaussian_filter1d(nominal, 0.032 / np.median(np.diff(t)))
    if n == 95:
        nominal *= 1.0 - window(t, 153.43, 154.3, 159.5, 160.6)
        nominal *= 1.0 - window(t, 120.88, 121.33, 130.43, 132.0)
        # Look ahead on the ramp to turn in with sufficient clearance.
        nominal = np.clip(nominal, -0.65, 0.65)
        pitch += 0.035 * window(t, 159.38, 159.559, 159.624, 159.92)
    yaw = yaw + nominal
    # Preserve freeze frames on camera flashes.
    if not hero:
        yaw[frame >= 1 + 245.76 * FPS] = np.where(
            frame[frame >= 1 + 245.76 * FPS] < 1 + 248.34 * FPS, 0, yaw[frame >= 1 + 245.76 * FPS]
        )
    rr = Rot.from_euler("xyz", np.stack([roll, pitch, yaw], axis=1))
    rot = mr * rr
    if not hero:
        v = np.where(
            ((abs(roll) > 0.0001) | (abs(pitch) > 0.0001)) & (t >= 134.0) & (t < CUT),
            np.maximum(0.0, envelope(rr)),
            0.0,
        )
        h += v
    # The origin is at the footprint, not the car centre.
    origin = track + trackz * h[:, None]
    pose_r = unflip(rot)
    road_r = unflip(mr)
    bdist = np.r_[
        0.0,
        np.cumsum(
            np.sqrt(np.sum(np.diff(origin, axis=0) ** 2, axis=1)) * (np.abs(np.diff(d)) < 38.0)
        ),
    ]
    effect = np.clip(motion / 29.0, 0, 1)
    bed = bdist + 1.28 * n
    jitter = effect * (
        0.00179 * np.sin(bed * 0.91)
        + 0.00214 * np.cos(bed * 0.5877)
        + 0.0013 * np.sin(bed * 1.76)
    )
    dyaw = gaussian_filter1d(np.gradient(nominal, t), max(0.5, 0.094 / np.median(np.diff(t))))
    stiff = ramps(motion, 1, 22)
    bend = curvature0 * R
    load = np.clip(
        (np.clip(motion, 0, 82) ** 2) * curvature0 * 0.000462 + 0.041 * dyaw, -0.034, 0.046
    )
    bounce = 0.012 * slip * np.sin(d * 0.895)
    lean = load + 0.0027 * effect * np.sin(0.53 * bed) + 0.7 * bounce
    tilt = 0.0037 * effect * np.cos(0.273 * bed) + 0.372 * bounce
    accel = np.clip(
        gaussian_filter1d(np.gradient(motion, t), max(0.5, 0.15 / np.median(np.diff(t)))), -14, 14
    )
    tilt -= 0.00115 * accel
    if not hero:
        tilt[cut] = 0
    if n == 95:
        # Weight shifts in the pit and on throttle. A visible spring rebound on landing.
        lean += 0.067 * window(t, 58.88, 59.18, 59.365, 59.593) - 0.047 * window(
            t, 59.451, 59.83, 60.94, 61.281
        )
        lean += 0.045 * window(t, 61.382, 61.517, 61.559, 61.782) - 0.016 * window(
            t, 61.57, 61.82, 61.863, 62.15
        )
        tilt += 0.014 * window(t, 120, 121.31, 125.61, 127.67)
        tilt += 0.026 * window(t, 153.44, 153.9, 154.14, 154.79)
        for time, amount in [
            (61.471, 0.048),
            (120.68, 0.013),
            (159.488, 0.071),
            (214.94, 0.018),
            (223.43, 0.019),
        ]:
            dt = np.maximum(0, t - time)
            q = -np.sin(dt * 17.0) * np.exp(-dt * 5.65) * amount
            jitter += q
            lean += q * 0.66
            tilt -= q * 0.287
        # Lower the otherwise static chassis as the engine catches in the dark.
        jitter += window(t, 2, 5, 22, 25) * (0.0019 * np.sin(112 * t) + 0.0013 * np.cos(69 * t))
    if n == 86:
        lean -= 0.017 * window(t, 119.5, 119.86, 120.68, 121.0)
    if n == 43 or n == 86:
        timer = 186.84 if n == 43 else 186.65
        jitter += 0.083 * window(t, timer, timer + 0.32, 192.95, 193.259)
        lean += 0.034 * window(t, timer, timer + 0.32, 189.52, 189.86) - 0.036 * window(
            t, 190.23, 190.61, 192.95, 193.259
        )
    # Do not move bodywork between exposures when the race clock is held.
    body = np.stack(
        [
            jitter,
            lean,
            tilt,
            0.00077 * effect * np.sin(bed * 0.311) + 0.0069 * slip * np.sin(bed * 0.328),
        ],
        axis=1,
    )
    dtimes = np.diff(t)
    # Steering derived from curvature. A trajectory-dependent countersteer handles the slides.
    steer = steer + np.clip(
        (2.64 * curvature0 + 2.44 * dyaw / np.maximum(5, motion)) * ramps(motion, 0.42, 5.8),
        -0.256,
        0.256,
    )
    wheels = []
    up = rr.as_matrix()[:, 2, :]
    if n == 95:
        tore = [ramps(t, RIP1 - 0.048, RIP1 + 0.28), ramps(t, RIP2 - 0.048, RIP2 + 0.28)]
        arms = window(t, 223.61, 225.77, 248.39, 251.65)
        thrust = F(
            221,
            0,
            224.2,
            0.198,
            225.8,
            1.0,
            226.58,
            0.333,
            227.81,
            0.819,
            228.6,
            0.14,
            229.75,
            0.91,
            230.55,
            0.33,
            231.651,
            1.0,
            232.55,
            0.24,
            233.91,
            0.873,
            235.5,
            0.15,
            237.54,
            0.926,
            238.96,
            0.21,
            240.97,
            1.0,
            243.01,
            0.392,
            244.45,
            0.917,
            245.76,
            1.0,
            248.34,
            1.0,
            249.7,
            0.42,
            251.65,
            0,
        )
    for k in range(4):
        sign = 1 if k % 2 else -1
        front = k >= 2
        st = steer * (1.0 + 0.045 * sign) if front else np.zeros(nsteps)
        camber = np.full(nsteps, -sign * 0.012)
        x = np.full(nsteps, c.wheelbase * (0.5 if front else -0.5))
        wy = np.full(nsteps, sign * (c.w - 0.144))
        z = np.full(nsteps, c.rise)
        comp = np.zeros(nsteps)
        if n == 95:
            if not front:
                comp = tore[k]
            # The front wheels reach, plant and pull with alternating thrust after the second failure.
            if front:
                pull = np.array(
                    [
                        thrust(
                            tt + (0 if sign < 0 else 0.632 * window(tt, 224, 225, 239, 243.54))
                        )
                        for tt in t
                    ]
                )
                # Gather the wheels under the front arches as the tongue takes over.
                plant = window(t, 241.54, 244.36, 248.36, 250.71)
                x += arms * (pull * 0.556 - 0.051) * (1.0 - 0.946 * plant)
                wy += (
                    sign * arms * ((0.321 + 0.081 * (1.0 - pull)) * (1.0 - plant) + 0.091 * plant)
                )
                camber += sign * arms * (0.059 + 0.052 * pull) * (1.0 - 0.721 * plant)
                st += sign * arms * (0.264 * (1 - pull) - 0.097) * (1.0 - 0.86 * plant)
            correction = (c.rise - 0.1331 * comp - h - x * up[:, 0] - wy * up[:, 1]) / np.maximum(
                0.33, up[:, 2]
            ) - z
            z += np.clip(correction, -0.127, 0.129) * ramps(t, 213.2, 214.31)
            z += 0.016 * arms * np.maximum(0, np.sin(d * 0.28)) * float(front)
            if not front:
                wy += sign * comp * 0.035
            z += 0.123 * window(t, 154.063, 155.66, 157.4, 159.439) * (-0.52 if front else -0.475)
            if front:
                st += 0.138 * sign * window(t, 154, 155.6, 157.3, 159.39)
            if k == 2:
                st += 0.31 * window(t, 15.62, 16.32, 18.51, 19.131)
            if k == 3:
                st += 0.29 * window(t, 15.62, 16.32, 18.51, 19.131)
        wloc = np.stack([x, wy, z], 1)
        wp = origin + rot.apply(wloc)
        # Angular advance per wheel is the projected path length at the hub.
        forward = rot.apply(np.stack([np.cos(st), np.sin(st), np.zeros(nsteps)], 1))
        ds0 = np.diff(wp, axis=0)
        run = np.sum(ds0 * normalize(forward[:-1] + forward[1:]), axis=1)
        run = np.where(np.abs(run) > 22.0, 0.0, run)
        radius = c.radius - 0.147 * comp
        speed = (
            run
            / np.maximum(0.23, radius[1:])
            * (1.0 - slip[1:] * (0.56 if n == 95 and not front else 0.27))
        )
        spin = np.r_[0, np.cumsum(speed)]
        wheels.append(np.stack([x, wy, z, camber, st, spin, comp], axis=1))
    # Preserve the exact orientation and contact patch of the decisive sample.
    held = (t > 245.0) & (t <= 248.34)
    contact = np.argmin(abs(t - 245.0))
    for channel in [origin, pose_r, road_r, body, *wheels, d, y, slip]:
        channel[held] = channel[contact]
    return {
        k: np.asarray(q, dtype="f")
        for k, q in dict(
            f=frame,
            pos=origin,
            rot=pose_r,
            base=road_r,
            body=body,
            tires=np.stack(wheels, 1),
            s=d,
            y=y,
            v=motion,
            slip=slip,
        ).items()
    }


def run():
    if "samples" not in globals():
        raise SystemExit("Missing production/edit/incident.npz")
    data = {}
    start = perf_counter()
    for n in GRIDS:
        hero = n in (95, 43, 86)
        if hero:
            frames = np.arange(-1.0, FRAMES + 2.1, 0.5)
        else:
            frames = np.unique(
                np.r_[np.arange(-1.0, FRAMES + 2.1, 1.0), f_at(CUT) - 0.59, f_at(CUT) - 0.41]
            )
        got = solve(n, frames)
        for k, v in got.items():
            assert np.all(np.isfinite(v)), (n, k)
            data[str(n) + "_" + k] = v
        print(n, "%.1fs" % (perf_counter() - start), "peak", round(got["v"].max(), 1), flush=True)
    np.savez(P / "edit" / "unsprung.npz", **data)


if __name__ == "__main__":
    run()
