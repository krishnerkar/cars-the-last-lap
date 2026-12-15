"""Match a recording of Second Unit's actual viewport to the camera negative.
Render the expanding frame and return at the resolution of the 4K master.
The dolly into the workspace samples the tracked camera gate three times per exposure.
"""

from pathlib import Path
import json, subprocess as sp, math, time
import cv2 as cv
import numpy as np

cv.setNumThreads(5)
BASE = Path(__file__).resolve().parents[2]
D = BASE / "Pullback/gate"
P = BASE / "build/pullback"
negative = BASE / "Pullback/Witness.mp4"
W, H, G = 3840, 2160, 1608
L, R = 190, 254
VERBOSE = {
    191,
    195,
    198,
    201,
    204,
    207,
    210,
    212,
    216,
    220,
    224,
    229,
    233,
    237,
    240,
    243,
    247,
    250,
    253,
}


def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t**3 * (10 + t * (-15 + 6 * t))


def phase(f):
    return smooth(189.5, 211.0, f) * (1 - smooth(233.0, 254.0, f))


def negative_weight(f):
    return 1.0 - smooth(200.0, 208.0, f) * (1.0 - smooth(235.0, 245.0, f))


def gate(f):
    m = json.loads((D / f"{f:04d}.json").read_text())
    assert m["frame"] == f and m["win"] == [2048, 1152] and m["camera"].endswith("In the air"), (
        str(m)
    )
    c = np.asarray(m["corners"])
    x, y = c.mean(axis=0)
    w, h = np.ptp(c, axis=0)
    assert abs(w / h - W / G) < 0.00045 and abs(x - 1690.5) < 0.5
    return float(x), float(y), float(w)


def compose(ui, film, g, f, alpha):
    a = phase(f)
    if a < 1e-6:
        return cv.copyMakeBorder(film, 276, 276, 0, 0, cv.BORDER_CONSTANT)
    x, y, w = g
    s0 = W / (w + 0.85)
    s1 = max(W / ui.shape[1], H / ui.shape[0])
    # Logarithmic zoom. Account for the outliner and the unequal toolbars when centering.
    s = math.exp(math.log(s0) * (1 - a) + math.log(s1) * a)
    tx = W * 0.5 + s1 * (x - ui.shape[1] * 0.5) * a
    ty = H * 0.5 + s1 * (y - ui.shape[0] * 0.5) * a
    mat = np.float64([[s, 0, tx - 0.5 - s * (x - 0.5)], [0, s, ty - 0.5 - s * (y - 0.5)]])
    back = cv.warpAffine(ui, mat, (W, H), flags=cv.INTER_CUBIC, borderMode=cv.BORDER_REPLICATE)
    matte = (H - G) / 2 * (1 - a)
    cut = math.floor(matte)
    if cut > 0:
        back[:cut] = 0
        back[-cut:] = 0
        back[cut] = (back[cut] * (1 - (matte - cut)) + 0.5).astype(back.dtype)
        back[-cut - 1] = (back[-cut - 1] * (1 - (matte - cut)) + 0.5).astype(back.dtype)
    if alpha <= 1e-7:
        return back
    width = min(W, (w + 0.85) * s)
    sf = width / W
    left = tx - width * 0.5
    top = ty - G * 0.5 * sf
    right = tx + width * 0.5
    btm = ty + G * 0.5 * sf
    i, j = max(0, math.floor(left)), max(0, math.floor(top))
    k, l = min(W, math.ceil(right)), min(H, math.ceil(btm))
    mat = np.float64(
        [[sf, 0, tx - 0.5 - i - (W - 1) * sf * 0.5], [0, sf, ty - 0.5 - j - (G - 1) * sf * 0.5]]
    )
    fore = cv.warpAffine(
        film, mat, (k - i, l - j), flags=cv.INTER_CUBIC, borderMode=cv.BORDER_REPLICATE
    )
    patch = back[j:l, i:k]
    if alpha < 0.999999:
        fore = cv.addWeighted(fore, alpha, patch, 1 - alpha, 0.0)
    patch[1:-1, 1:-1] = fore[1:-1, 1:-1]
    for dst, src, r in [
        (patch[0], fore[0], 1 - max(0, top - j)),
        (patch[-1], fore[-1], 1 - max(0, l - btm)),
        (patch[:, 0], fore[:, 0], 1 - max(0, left - i)),
        (patch[:, -1], fore[:, -1], 1 - max(0, k - right)),
    ]:
        dst[:] = (dst * (1 - r) + src * r + 0.5).astype(dst.dtype)
    return back


def frame(f, pic):
    g = gate(f)
    u = cv.imread(str(D / f"{f:04d}.png"), cv.IMREAD_COLOR)
    assert u.shape[:2] == (2304, 4096)
    u = u.astype(np.uint16) * 257
    a = negative_weight(f)
    if abs(phase(f + 0.5) - phase(f - 0.5)) < 0.003:
        return compose(u, pic, g, f, a)
    z = compose(u, pic, g, f - 0.148, a)
    z = cv.addWeighted(z, 0.5, compose(u, pic, g, f, a), 0.5, 0.0)
    return cv.addWeighted(z, 2.0 / 3, compose(u, pic, g, f + 0.148, a), 1.0 / 3, 0.0)


def shoot():
    if not D.is_dir():
        raise SystemExit("Unzip Through_the_Lens_Plates.zip at the root of the repository first.")
    P.mkdir(parents=True, exist_ok=True)
    start = time.monotonic()
    raw = P / "gate.work.mkv"
    final = P / "gate.mkv"
    shots = P / "proof"
    shots.mkdir(exist_ok=True)
    ff = [
        "ffmpeg",
        "-nostdin",
        "-v",
        "error",
        "-xerror",
        "-threads",
        "4",
        "-filter_threads",
        "3",
        "-y",
    ]
    n = R - L + 1
    inside = sp.Popen(
        [
            *ff,
            "-ss",
            f"{(L - 1) / 24:.9f}",
            "-i",
            negative,
            "-an",
            "-map",
            "0:v:0",
            "-frames:v",
            str(n),
            "-vf",
            "scale=iw:ih:flags=accurate_rnd+lanczos+full_chroma_int:in_color_matrix=bt709:in_range=tv:out_range=pc,format=bgr48le",
            "-c:v",
            "rawvideo",
            "-pix_fmt",
            "bgr48le",
            "-f",
            "rawvideo",
            "-",
        ],
        stdout=sp.PIPE,
    )
    out = sp.Popen(
        [
            *ff,
            "-f",
            "rawvideo",
            "-pix_fmt",
            "bgr48le",
            "-s",
            f"{W}x{H}",
            "-framerate",
            "24",
            "-i",
            "-",
            "-an",
            "-vf",
            "scale=iw:ih:flags=lanczos+accurate_rnd+full_chroma_int:out_color_matrix=bt709:in_range=pc:out_range=tv,format=yuv420p10le,setsar=1",
            "-c:v",
            "ffv1",
            "-coder",
            "1",
            "-context",
            "0",
            "-slicecrc",
            "1",
            "-threads:v",
            "5",
            "-level",
            "3",
            "-g",
            "1",
            "-color_range",
            "tv",
            "-colorspace",
            "bt709",
            "-color_primaries",
            "bt709",
            "-color_trc",
            "bt709",
            raw,
        ],
        stdin=sp.PIPE,
    )
    try:
        for f in range(L, R + 1):
            pic = np.frombuffer(inside.stdout.read(W * G * 6), dtype=np.uint16).reshape(G, W, 3)
            result = frame(f, pic)
            if f in VERBOSE:
                sm = (
                    cv.resize(result, (1024, 576), interpolation=cv.INTER_AREA) / 257 + 0.5
                ).astype(np.uint8)
                cv.imwrite(str(shots / f"{f:04d}.jpg"), sm, [cv.IMWRITE_JPEG_QUALITY, 97])
            out.stdin.write(result.data)
            if f % 5 == 0:
                print(f, round(time.monotonic() - start, 2), flush=True)
    finally:
        inside.stdout.close()
        out.stdin.close()
        code1, code2 = inside.wait(), out.wait()
        if code1 or code2:
            raise RuntimeError(f"FFmpeg failed ({code1}, {code2})")
    assert (
        int(
            sp.check_output(
                [
                    "ffprobe",
                    "-v",
                    "error",
                    "-count_packets",
                    "-select_streams",
                    "v:0",
                    "-show_entries",
                    "stream=nb_read_packets",
                    "-of",
                    "csv=p=0",
                    raw,
                ]
            )
        )
        == n
    )
    raw.replace(final)
    print("Ready", n, final.stat().st_size, flush=True)


if __name__ == "__main__":
    shoot()
