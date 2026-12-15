# Every Angle

[Take the camera](https://cars.krish.sh/#explore) · [Watch the walkthrough](https://cars.krish.sh/#walkthrough) · [Download the 4K cut](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/Every_Angle_4K.mp4)

Pick a driver at the stripe. Each image opens the same instant, frame 5881.

| [95 · McQueen](https://cars.krish.sh/?frame=5881&view=orbit&car=95#explore) | [43 · The King](https://cars.krish.sh/?frame=5881&view=orbit&car=43#explore) | [86 · Hicks](https://cars.krish.sh/?frame=5881&view=orbit&car=86#explore) |
| --- | --- | --- |
| [![No. 95 at the line](../docs/assets/orbit-5881.jpg)](https://cars.krish.sh/?frame=5881&view=orbit&car=95#explore) | [![No. 43 at the line](../docs/assets/orbit-5881-43.jpg)](https://cars.krish.sh/?frame=5881&view=orbit&car=43#explore) | [![No. 86 at the line](../docs/assets/orbit-5881-86.jpg)](https://cars.krish.sh/?frame=5881&view=orbit&car=86#explore) |

## Using the camera

Drag to turn. Scroll or pinch to change the distance. Shift-drag, right-drag or move two fingers together to pan. Double-click or double-tap to reset. On a phone, tap the track to hide the controls and tap again to bring them back.

| Key | Action |
| --- | --- |
| **1–5** | Orbit, hood FPV, chase, drone, film lens |
| **D** | Change the car you follow |
| **Space** or **K** | Play or pause |
| **,** and **.** | Step backward and forward by one frame |
| **Arrows** and **+ / −** | Turn and zoom |
| **R** | Reset the camera |
| **H** · **F** | Hide controls · toggle full screen |
| **C** · **M** | Toggle captions · mute |
| **Esc** | Dismiss a menu, restore controls or exit |

Use the chapter menu to jump to any of 13 moments. Tap the speed beside the clock for half or quarter speed. **Share view** pauses and copies a link containing the frame, lens, car and offsets. If clipboard access is blocked, the link appears for manual copying.

The [film camera](https://cars.krish.sh/?frame=3769&view=lens#explore) uses the shot that was active in Blender. [Drone](https://cars.krish.sh/?frame=3769&view=drone#explore) shows the opening underneath McQueen.

| Film camera | Drone |
| --- | --- |
| [![Low camera at the jump](../docs/assets/lens-3769.jpg)](https://cars.krish.sh/?frame=3769&view=lens#explore) | [![The same jump from above](../docs/assets/drone-3769.jpg)](https://cars.krish.sh/?frame=3769&view=drone#explore) |

## How it works

The 3D player covers the on-track portion of the movie, frames **768–5996** at 24 fps. The opening and closing shots are in the full film. The real-time version uses a lighter set, materials and effects for WebGL 2. Cycles supplies the finished film.

* [Loading](src/load.js) starts when someone asks for 3D. The player selects the appropriate texture set, streams the scene in parallel and checks lengths before decoding. The [deck](../web/assets/deck.js) releases an idle world after 45 seconds.
* [The clock](src/race.js) reconstructs the motion buffers. Playback follows the soundtrack. Paused frames and scrubbing use the same frame numbers. The jump from lap to lap is a cut, so the cars never interpolate through the middle of the speedway.
* [The lenses](src/lenses.js) attach to the selected car or to the film camera. [Pointer input](src/pointer.js) adds offsets while the base camera keeps moving. [The renderer](src/world.js) resets motion history at a cut so two unrelated shots never smear together.
* [The film player](../web/assets/cinema.js) maps highlights and the walkthrough to race time. The video pauses on frame 3769 while the camera travels around the jump. Try [taking over during the orbit](https://cars.krish.sh/?frame=429#walkthrough) with **View in 3D**.

## Run the player

From the repository root, run `python3 tools/screen.py` and open [the local 3D view](http://127.0.0.1:8080/#explore). No JavaScript build is necessary. For adaptive 4K video, run `python3 tools/screen.py --adaptive` instead.

| Package | Installed under `web/media` |
| --- | --- |
| [Web](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/The_Last_Lap_Web.zip) | Four progressive video files, about 140 MB |
| [Scene](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/The_Last_Lap_Scene.zip) | Geometry, animation, textures, previews and commentary, about 53 MB |
| [Streaming](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/The_Last_Lap_Streaming.zip) | Optional four-quality HLS streams of the film and walkthrough, about 845 MB |

To install from already downloaded ZIPs, use `python3 tools/screen.py --from-dir ~/Downloads --adaptive --install-only`. Use `--check --adaptive` to check all 626 files without contacting GitHub. Omit `--adaptive` if you have only Web and Scene.

## Rebuild WebGL

Use Node.js 22 and npm. The [bundle](../web/assets/engine.js) is committed so a clone can play the scene using only the Python server.

```sh
npm ci --prefix replay --ignore-scripts
npm run build --prefix replay
```

## Capture the walkthrough

[record.py](record.py) reads the real page, runs its WebGL renderer at 3840 × 2160, and advances one output frame at a time. [record.js](record.js) sets a fixed clock and pixel budget for that session. [gesture.js](gesture.js) draws the cursor and key cues. The film sections wait for the 4K stream to present the correct frame. These scripts run only during capture.

Start `python3 tools/screen.py --adaptive` and keep it open. In a second terminal with Python, Playwright, Google Chrome and WebGL 2 available, run the following from the root.

```sh
python3 -m pip install playwright
python3 replay/record.py --small --sample 0 102 197 340 428 495 615 665
python3 replay/record.py
```

The first pass writes small checks to `build/record/draft`. The second writes 696 JPEGs to `build/record/frames` and needs roughly 2.3 GB free. Use `--redo` to replace existing frames. The capture scripts produce the picture. The finished [walkthrough](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/Every_Angle_4K.mp4) adds the closing fade, commentary and music.
