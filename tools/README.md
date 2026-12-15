# Camera tools

[Film](../) · [Six paired shots](../cameras/) · [Blender download and setup](../blender/) · [Local player](../replay/)

Run these commands from the repository root. The first two tools only need Python 3.10 or later. The last two run inside Blender 4.5.

## Look up a frame

```sh
python3 tools/shot.py 3769
python3 tools/shot.py 02:37:00
python3 tools/shot.py --unit 216
python3 tools/shot.py --verify
```

The first two lookups find the same shot. The timecode is minutes, seconds and frames. The verifier walks both camera tracks, checks the cut boundaries and rotations, and checks how the highlights map to the race.

## Run a local screening

```sh
python3 tools/screen.py
python3 tools/screen.py --check
```

The [local server](screen.py) listens on `127.0.0.1` and serves only the `web` directory. It installs the video and 3D files from the [release](https://github.com/krishnerkar/cars-the-last-lap/releases/tag/v1.0.0), checking the ZIP and every member against [media.json](media.json). It stops if an existing file differs. Move or rename that file before reinstalling. Use `--port 8090` to choose another port or `--offline` to prevent downloads.

## Render one frame

Unzip [the projects](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/The_Last_Lap_Blender.zip) beside the repository. These examples assume the resulting folder is `../The Last Lap`. Use the path to the Blender executable in place of `blender` if needed. On macOS this is usually `/Applications/Blender.app/Contents/MacOS/Blender`.

```sh
blender -b "../The Last Lap/The Last Lap.blend" --python-exit-code 1 -P tools/still.py -- 3769 --draft --out jump.png
blender -b "../The Last Lap/The Last Lap.blend" --python-exit-code 1 -P tools/still.py -- 5783 --car 43 --view chase --percent 50 --samples 16 --out chase.png
blender -b "../The Last Lap/Second Unit.blend" --python-exit-code 1 -P tools/still.py -- 216 --draft --out crane.png
```

Omit `--out` to inspect the shot. The default image size is 25% of the project resolution. `--draft` uses Blender Workbench. For Cycles use `--percent 100` for the full frame. The other available mounts are `hood` and `drone`. A render leaves the project untouched.

## Measure a new camera track

```sh
blender -b "../The Last Lap/The Last Lap.blend" --python-exit-code 1 -P tools/camera_track.py -- my-film.csv
blender -b "../The Last Lap/Second Unit.blend" --python-exit-code 1 -P tools/camera_track.py -- my-unit.csv
```

Each command samples the active camera after constraints have been evaluated. Choose a new output name. The script refuses to overwrite an existing CSV. For the car motion itself, see [the production scripts](../production/).
