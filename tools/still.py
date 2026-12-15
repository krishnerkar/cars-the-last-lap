"""Read a released Blender file and optionally render a single frame.

blender -b "The Last Lap.blend" -P tools/still.py -- 3769 --out jump.png
blender -b "The Last Lap.blend" -P tools/still.py -- 1445 --car 95 --view hood --out hood.png
blender -b "Second Unit.blend" -P tools/still.py -- 216 --out rig.png

Without --out, inspect only. A render never overwrites a .blend file.
"""

import argparse
from pathlib import Path
import sys

import bpy


def check():
    data = bpy.data
    missing = [i.name for i in data.images if i.source == "FILE" and not i.packed_file]
    missing.extend(s.name for s in data.sounds if not s.packed_file)
    if missing or data.libraries or data.movieclips or data.cache_files:
        raise RuntimeError(f"Unpacked dependencies: {missing}")
    if any(t.use_module for t in data.texts):
        raise RuntimeError("Unexpected auto-run text")
    print(f"{len(data.images)} images and {len(data.sounds)} sounds. No external media needed.")
    for scene in data.scenes:
        n = sum(bool(m.camera) for m in scene.timeline_markers)
        print(f"{scene.name} · {scene.frame_end} frames · {n} camera cuts")
        if scene.render.fps != 24 or scene.render.fps_base != 1:
            raise RuntimeError("Expected the 24 fps release")


def select(args):
    data = bpy.data
    if len(data.scenes) == 1 and data.scenes[0].frame_end == 288:
        if args.view:
            raise ValueError("Car-mounted cameras are in The Last Lap.blend.")
        scene = data.scenes[0]
        if sum(bool(m.camera) for m in scene.timeline_markers) != 2:
            raise ValueError("Expected both moves.")
    elif len(data.scenes) == 2:
        film, free = data.scenes
        if (
            film.frame_end != 6180
            or free.frame_end != 6048
            or sum(bool(m.camera) for m in film.timeline_markers) != 153
        ):
            raise ValueError("Expected the film and the free camera scene.")
        scene = free if args.view else film
        if not args.view and args.frame > 6168:
            raise ValueError("The final 12 frames in the edit are black.")
    else:
        raise ValueError("Open a released Blender file.")
    if not scene.frame_start <= args.frame <= scene.frame_end:
        raise ValueError("Frame out of range.")
    bpy.context.window.scene = scene
    scene.frame_set(args.frame)
    if args.view:
        rig = {"".join(o.name.lower().split()): o for o in scene.objects if o.type == "CAMERA"}
        key = f"{args.car}/{args.view}"
        if key not in rig:
            raise ValueError(
                "Expected a car mount with name " + key + ", found " + ", ".join(rig)
            )
        scene.camera = rig[key]
    bpy.context.view_layer.update()
    return scene


def render(scene, args):
    output = args.out.resolve()
    if output.suffix.lower() != ".png" or output.exists():
        raise ValueError("Give a new PNG path to --out.")
    output.parent.mkdir(parents=True, exist_ok=True)
    r = scene.render
    r.use_sequencer = False
    r.use_persistent_data = False
    r.filepath = str(output)
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGB"
    r.image_settings.color_depth = "8" if args.draft else "16"
    r.resolution_percentage = args.percent
    r.use_stamp = False
    if args.draft:
        # Volumes are wire envelopes in the viewport. Workbench would draw them as
        # opaque gray blobs. Disable them only in this throwaway inspection render.
        for obj in scene.objects:
            if obj.display_type == "WIRE" and obj.type in {"MESH", "VOLUME", "CURVE"}:
                obj.hide_render = True
        r.engine = "BLENDER_WORKBENCH"
        r.use_compositing = False
        r.use_motion_blur = False
        scene.view_settings.view_transform = "Standard"
        scene.view_settings.look = "None"
        scene.view_settings.exposure = 0
        display = scene.display
        display.render_aa = "8"
        shading = display.shading
        shading.light = "STUDIO"
        shading.studio_light = "studio.sl"
        shading.color_type = "SINGLE"
        shading.single_color = (0.57, 0.59, 0.613)
        shading.background_type = "WORLD"
        scene.world.color = (0.10, 0.116, 0.143)
        shading.show_cavity = True
        shading.cavity_type = "BOTH"
        shading.show_shadows = True
        shading.shadow_intensity = 0.32
    else:
        r.engine = "CYCLES"
        if args.samples:
            scene.cycles.samples = args.samples
    bpy.ops.render.render(write_still=True)
    if not output.is_file():
        raise RuntimeError("No output")


def main():
    cli = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    cli.add_argument("frame", type=int)
    cli.add_argument("--car", type=int, choices=(95, 86, 43), default=95)
    cli.add_argument("--view", choices=("hood", "chase", "drone"))
    cli.add_argument("--out", type=Path)
    cli.add_argument(
        "--draft", action="store_true", help="Use the Workbench studio instead of Cycles."
    )
    cli.add_argument(
        "--percent", type=int, default=25, help="Percentage of the 3840 × 1608 frame."
    )
    cli.add_argument("--samples", type=int, help="Override the project’s Cycles sample limit.")
    args = cli.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
    if not 1 <= args.percent <= 100 or (args.samples is not None and args.samples < 1):
        cli.error("Use 1 to 100 percent and a positive sample count.")
    check()
    scene = select(args)
    print(
        f"Frame {scene.frame_current} · {scene.camera.name} · {scene.camera.data.lens:.3f} mm",
        flush=True,
    )
    if args.out:
        render(scene, args)


if __name__ == "__main__":
    main()
