"""Four contact patches for McQueen during the catch on the infield.
Solve the wheel supports on the curved apron and then let the body oscillate.
Works at every half-frame. This finishes the chassis and suspension channels from motion.py."""

from pathlib import Path
from course import *
from scipy.spatial.transform import Rotation as Rot

P = Path(__file__).resolve().parents[1]
dest = P / "edit"


def activation(f):
    return smooth(2928.5, 2935.5, f) * (1 - smooth(3117.0, 3123.5, f))


def at_ground(xx, s, y):
    # Invert the station-to-world map at the expected contact. The state
    # includes the elevation change as the apron winds down from 29 degrees.
    def location(u, v):
        return np.array(point(u, v))

    for i in range(4):
        u = location(s, y)
        a, b = location(s + 0.006, y) - u, location(s, y + 0.006) - u
        n = np.cross(a, b)
        n /= np.linalg.norm(n)
        target = xx - 0.42 * n
        d = np.linalg.solve(np.stack([a[:2], b[:2]], axis=1), target[:2] - u[:2]) * 0.006
        s += d[0]
        y += d[1]
        if np.linalg.norm(d) < 0.0003:
            break
    u = location(s, y)
    # The turf is set 9 mm down. Grass and the painted field sit above it.
    turf = smooth(12.51, 12.88, y)
    return (xx - u) @ n - 0.4215 + turf * 0.0105, n


def solve(s, y, p, q, x):
    pos = p.astype("f8")
    rot = Rot.from_quat(q[[1, 2, 3, 0]])

    def gaps(X, O, V):
        h = X + O.apply(V)
        z = [at_ground(a, s, y) for a in h]
        return np.array([a[0] for a in z]), np.stack([a[1] for a in z])

    pts = x[:, :3].astype("f8")
    before = gaps(pos, rot, pts)[0]
    # Resolve common heave, roll and pitch. Each strut then absorbs the
    # much smaller differences when the tyres are on divergent surfaces.
    for i in range(3):
        e, N = gaps(pos, rot, pts)
        local = rot.inv().apply(N)
        jac = np.column_stack((N[:, 2], np.cross(pts, local)[:, :2]))
        dh, dr, dp = np.linalg.lstsq(jac, -e, rcond=None)[0]
        pos[2] += dh
        rot = rot * Rot.from_rotvec([dr, dp, 0])
    for j in range(2):
        e, N = gaps(pos, rot, pts)
        pts[:, 2] -= e / rot.inv().apply(N)[:, 2]
    after = gaps(pos, rot, pts)[0]
    quat = rot.as_quat()[[3, 0, 1, 2]]
    if np.dot(quat, q) < 0:
        quat *= -1
    return before, after, pos, quat, pts[:, 2]


def norm(y):
    return y / np.maximum(np.linalg.norm(y, axis=-1, keepdims=True), 1.0e-10)


def run():
    d = {k: q for k, q in np.load(dest / "unsprung.npz", allow_pickle=False).items()}
    f, pp, qq, bb, body, s, y, tire = [
        d["95_" + k] for k in ["f", "pos", "rot", "base", "body", "s", "y", "tires"]
    ]
    changes = np.flatnonzero((f >= 2928.5) & (f <= 3123.5))
    frames = f[changes]
    records = []
    before0 = {k: v.copy() for k, v in d.items() if k.startswith("95_")}
    for i in changes:
        a = activation(f[i])
        t = (f[i] - 1.0) / 24.0
        before, after, pos, quat, z = solve(s[i], y[i], pp[i], qq[i], tire[i])
        # Small amount of vertical heave is reserved for the sprung chassis.
        # A controlled catch over the transition and a pitch back on throttle.
        q0 = Rot.from_quat(qq[i][[1, 2, 3, 0]])
        q1 = Rot.from_quat(quat[[1, 2, 3, 0]])
        dr, dp, dy = (q1.inv() * q0).as_euler("xyz")
        pp[i] += (pos - pp[i]) * a
        qq[i] = norm((1.0 - a) * qq[i] + a * quat)
        tire[i, :, 2] += (z - tire[i, :, 2]) * a
        # Countersteer is legible without pushing the rim through the arch.
        tire[i, 2:, 4] *= 1.0 - 0.241 * a
        body[i, 0] += a * (
            0.002
            + 0.0098 * np.sin(t * 5.676)
            + 0.004 * np.sin(s[i] * 1.139)
            + 0.008 * np.sin(s[i] * 0.897)
        )
        body[i, 1] += a * (np.clip(dr, -0.076, 0.042) * 0.43 - 0.009 * sin(8.03 * t))
        body[i, 2] += a * (np.clip(dp, -0.07, 0.07) * 0.393 - 0.014)
        records.append([f[i], a, *before, *after, *z])
    report = np.asarray(records)
    old = report[report[:, 1] == 1, 2:6]
    new = report[report[:, 1] == 1, 6:10]
    struts = report[report[:, 1] == 1, 10:14]
    print(
        "Before",
        old.min(),
        old.max(),
        "corrected",
        new.min(),
        new.max(),
        "stroke",
        struts.min() - 0.421,
        struts.max() - 0.421,
        flush=True,
    )
    assert np.max(np.abs(new)) < 0.0005
    assert np.max(np.abs(struts - 0.421)) < 0.09
    print(
        "Range",
        frames[0],
        frames[-1],
        np.mean(np.abs(old)),
        "m to",
        np.mean(np.abs(new)),
        flush=True,
    )
    np.savez(dest / "action.npz", **d)
    np.savetxt(
        dest / "contact.csv",
        report,
        fmt="%.7f",
        delimiter=",",
        header="frame,weight,oldRR,oldRL,oldFR,oldFL,newRR,newRL,newFR,newFL,strokeRR,strokeRL,strokeFR,strokeFL",
    )


if __name__ == "__main__":
    run()
