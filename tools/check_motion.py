"""Check the released contact solve and the reconstructed half-frame motion."""

import argparse
import hashlib
from pathlib import Path
import numpy as np

EDIT = Path(__file__).resolve().parents[1] / "production/edit"
COLLISION = "b691f975fc08a0844c5855de4ef6e1a0004bddbdfeb0c8c39f9fbf87f7eaa430"
RACE = "d82049ffbd06d27c6030ac2e6e9dd23aff416228745c05a81b1c6027567c14a2"


def inspect(path, expected, incident=False):
    if not path.is_file():
        raise SystemExit(
            f"Missing {path.name}. Follow the steps in production/README.md."
        )
    h = hashlib.sha256()
    with np.load(path, allow_pickle=False) as z:
        if incident:
            if z["contacts"].shape != (149, 6) or z["samples"].shape != (1901, 33, 8):
                raise SystemExit(f"Unexpected dimensions in {path.name}")
        else:
            numbers = {int(k.split("_")[0]) for k in z.files}
            if len(numbers) != 36 or len(z.files) != 360:
                raise SystemExit("Expected ten channels per car for 36 cars")
            for number in sorted(numbers):
                timeline = z[f"{number}_f"]
                if number in (95, 86, 43):
                    ok = np.array_equal(timeline, np.arange(-1, 6050.5, 0.5))
                else:
                    # Two additional keys isolate the cut across laps.
                    whole = timeline[timeline == np.floor(timeline)]
                    ok = (
                        len(timeline) == 6054
                        and np.all(np.diff(timeline) > 0)
                        and np.array_equal(whole, np.arange(-1, 6051))
                    )
                if not ok:
                    raise SystemExit(f"Invalid clock on car {number}")
        # Hash names, shapes, dtypes and samples, independent of ZIP metadata.
        for k in sorted(z.files):
            a = z[k]
            if not np.isfinite(a).all():
                raise SystemExit(f"Nonfinite values in {path.name}, {k}")
            h.update((k + " " + a.dtype.str + " " + str(a.shape) + "\n").encode())
            h.update(a.tobytes())
        print(f"{path.name}   {len(z.files)} arrays   {h.hexdigest()}")
    if h.hexdigest() != expected:
        raise SystemExit(
            "Samples differ from the release. Check numerical library versions and platform."
        )


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument(
        "--incident", action="store_true", help="Also check a fresh crash.py bake."
    )
    args = cli.parse_args()
    inspect(EDIT / "incident.npz", COLLISION, True)
    if args.incident:
        inspect(EDIT / "incident-test.npz", COLLISION, True)
    inspect(EDIT / "action.npz", RACE)
