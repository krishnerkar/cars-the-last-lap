"""Look up any camera by frame or by 24 fps timecode. No external modules."""

import argparse
import csv
import math
from pathlib import Path

CAMERAS = Path(__file__).resolve().parents[1] / "cameras"
PAIRS = (1254, 1445, 2645, 3769, 5369, 5783)


def read(name):
    with (CAMERAS / name).open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def timecode(frame):
    seconds, ff = divmod(frame - 1, 24)
    minutes, ss = divmod(seconds, 60)
    return f"{minutes:02d}:{ss:02d}:{ff:02d}"


def parse(value):
    if value.isdecimal():
        return int(value)
    parts = value.split(":")
    if len(parts) == 3 and all(n.isdecimal() for n in parts):
        m, s, f = map(int, parts)
        if s < 60 and f < 24:
            return 1 + 24 * (60 * m + s) + f
    raise argparse.ArgumentTypeError("Use a one-based frame or MM:SS:FF at 24 fps.")


def check(rows, shots, duration):
    if len(rows) != duration:
        raise ValueError("Wrong track length")
    first = 1
    for n, shot in enumerate(shots, 1):
        end = int(shot["last"])
        if int(shot["first"]) != first or first > end or int(shot["shot"]) != n:
            raise ValueError(f"Cut {n} is out of sequence")
        if "in_24" in shot:
            if timecode(first) != shot["in_24"] or timecode(end) != shot["out_24_inclusive"]:
                raise ValueError(f"Timecode error at cut {n}")
        for f in range(first, end + 1):
            row = rows[f - 1]
            if not all(math.isfinite(float(v)) for v in row.values()):
                raise ValueError(f"Non-finite camera property at {f}")
            if int(row["frame"]) != f or int(row["shot"]) != n:
                raise ValueError(f"Cut mismatch at frame {f}")
            if abs(sum(float(row[k]) ** 2 for k in ("qw", "qx", "qy", "qz")) - 1) > 1e-5:
                raise ValueError(f"Invalid rotation at {f}")
            if min(float(row[k]) for k in ("sensor_mm", "lens_mm", "focus_m", "f_stop")) <= 0:
                raise ValueError(f"Invalid lens at {f}")
        first = end + 1
    if first != duration + 1:
        raise ValueError("Unaccounted frames")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("frame", type=parse, nargs="?", help="Frame or MM:SS:FF")
    parser.add_argument(
        "--unit", action="store_true", help="Look in Second Unit instead of the race."
    )
    parser.add_argument(
        "--verify", action="store_true", help="Check every frame, cut and rotation."
    )
    args = parser.parse_args()
    film, crew = read("film.csv"), read("unit.csv")
    shots = read("shots.csv")
    moves = [
        dict(shot=1, first=1, last=120, name="The wall", rig="Witness"),
        dict(shot=2, first=121, last=288, name="Through the lens", rig="Witness"),
    ]
    if args.verify:
        check(film, shots, 6168)
        check(crew, moves, 288)
        if len(shots) != 153:
            raise ValueError("Expected 153 shots.")
        h = read("highlights.csv")
        start = 1
        for r in h:
            first, last = int(r["first"]), int(r["last"])
            if first != start or last - first != int(r["source_last"]) - int(r["source_first"]):
                raise ValueError(f"Bad highlight cut at {start}")
            start = last + 1
        if start != 1439 or len(h) != 29:
            raise ValueError("Wrong highlight length")
        print(
            "Verified 6,168 film samples, 153 cameras, 288 second-unit samples and 29 highlight cuts."
        )
        if args.frame is None:
            return
    f = args.frame if args.frame is not None else (216 if args.unit else 3769)
    if not 1 <= f <= (288 if args.unit else 6180):
        parser.error("Select a frame within the scene.")
    if not args.unit and f > 6168:
        print(f"{timecode(f)} · {f} · Black in the edit. No picture camera.")
        return
    row = (crew if args.unit else film)[f - 1]
    n = int(row["shot"])
    shot = (moves if args.unit else shots)[n - 1]
    print(f"{timecode(f)} · Frame {f} · {n:03d} · {shot['name']} ({shot['rig']})")
    print(f"Frames {shot['first']}–{shot['last']} inclusive")
    print(
        f"{float(row['lens_mm']):.3f} mm · f/{float(row['f_stop']):.2f} · "
        f"{float(row['focus_m']):.3f} m focus · {float(row['shutter_frames']) * 360:.1f}° shutter"
    )
    print("Camera XYZ in metres", *(row[a + "_m"] for a in "xyz"))
    print("Rotation WXYZ", *(row["q" + a] for a in "wxyz"))
    if not args.unit and 768 <= f <= 5996:
        print(f"https://cars.krish.sh/?frame={f}&view=lens#explore")
    if not args.unit and f in PAIRS:
        print(f"https://cars.krish.sh/?frame={f}#inside")


if __name__ == "__main__":
    main()
