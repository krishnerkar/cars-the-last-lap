"""Extract the active lens and the evaluated world transform at every picture frame.

blender -b "The Last Lap.blend" --python-exit-code 1 -P tools/camera_track.py -- film.csv
blender -b "Second Unit.blend" --python-exit-code 1 -P tools/camera_track.py -- unit.csv

This reads animation through Blender's dependency graph. It never saves the scene.
"""

import argparse
import csv
from pathlib import Path
import sys
from time import monotonic

import bpy


def track(scene, destination, end):
    markers = {m.frame: m for m in scene.timeline_markers if m.camera}
    first = scene.frame_start
    assert first in markers
    previous = None
    start = monotonic()
    with destination.open("x", encoding="utf8", newline="") as handle:
        out = csv.writer(handle, lineterminator="\n")
        out.writerow(
            (
                "frame",
                "shot",
                "x_m",
                "y_m",
                "z_m",
                "qw",
                "qx",
                "qy",
                "qz",
                "lens_mm",
                "sensor_mm",
                "shift_x",
                "shift_y",
                "focus_m",
                "f_stop",
                "dof",
                "shutter_frames",
                "blur",
            )
        )
        shot = 0
        for frame in range(first, end + 1):
            scene.frame_set(frame)
            if frame in markers:
                shot += 1
                camera = markers[frame].camera
                previous = None
            if scene.camera != camera:
                raise ValueError(f"Unexpected camera at frame {frame}")
            current = camera.evaluated_get(bpy.context.evaluated_depsgraph_get())
            point, rotation, _ = current.matrix_world.decompose()
            if previous is not None:
                rotation.make_compatible(previous)
            previous = rotation.copy()
            lens = current.data
            dof = lens.dof
            focus = dof.focus_distance
            if dof.focus_object is not None:
                axis = current.matrix_world.col[2].to_3d().normalized()
                focus = abs((point - dof.focus_object.matrix_world.translation).dot(axis))
            row = [
                *point,
                *rotation,
                lens.lens,
                lens.sensor_width,
                lens.shift_x,
                lens.shift_y,
                focus,
                dof.aperture_fstop,
            ]
            out.writerow(
                [
                    frame,
                    shot,
                    *(round(n, 7) for n in row),
                    int(dof.use_dof),
                    round(scene.render.motion_blur_shutter, 6),
                    int(scene.render.use_motion_blur),
                ]
            )
            if frame in (first, 24, end) or frame % 240 == 0:
                print(
                    f"{destination.name} | {frame}/{end} | {camera.name} | "
                    f"{lens.lens:.2f} mm | {monotonic() - start:.1f} s",
                    flush=True,
                )
    assert shot == len(markers)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("new_csv", type=Path, help="New file, never overwritten")
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    scene = bpy.context.scene
    # The last half-second of the race is black in the final edit.
    if scene.frame_end == 6180:
        track(scene, args.new_csv, 6168)
    elif scene.frame_end == 288:
        track(scene, args.new_csv, 288)
    else:
        parser.error("Open the Film scene or Second Unit first.")


if __name__ == "__main__":
    main()
