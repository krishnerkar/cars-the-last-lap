[![Cars · The Last Lap. McQueen clears the pileup at the speedway.](gh_og_share_image.png)](https://cars.krish.sh/)

# Cars · The Last Lap

**[Watch the full race](https://cars.krish.sh/#race)** · **[Explore in 3D](https://cars.krish.sh/#explore)** · [29-second walkthrough](https://cars.krish.sh/#walkthrough) · [Behind the scenes](https://cars.krish.sh/#behind) · [Highlights](https://cars.krish.sh/#highlights)

A 4K fan film by [Krish Nerkar](https://x.com/krishnerkar), inspired by the opening race in Disney and Pixar’s *Cars*. I built it with Codex and Blender. The film runs for 4 minutes and 17½ seconds, with a new score, race commentary and 36 cars on the track.

## Take the camera

[Ride with McQueen](https://cars.krish.sh/fpv) as he threads between two cars. Drag to look around or switch to Hicks or The King. The race starts muted. If you prefer reduced motion or your browser blocks autoplay, press **Play** to start.

[Freeze the jump at 02:37](https://cars.krish.sh/?frame=3769&view=orbit&car=95#explore). Drag around McQueen until you can see the two cars underneath him. Switch to **FPV** to see how little of the crash is visible over the hood. Hit **Space** to ride out the landing.

| [Orbit](https://cars.krish.sh/?frame=3769&view=orbit&car=95#explore) | [FPV](https://cars.krish.sh/?frame=3769&view=fpv&car=95#explore) | [Chase](https://cars.krish.sh/?frame=3769&view=chase&car=95#explore) |
| --- | --- | --- |
| [![Orbit the jump](docs/assets/orbit-3769.jpg)](https://cars.krish.sh/?frame=3769&view=orbit&car=95#explore) | [![McQueen’s view over the hood](docs/assets/fpv-3769.jpg)](https://cars.krish.sh/?frame=3769&view=fpv&car=95#explore) | [![Chase camera behind McQueen](docs/assets/chase-3769.jpg)](https://cars.krish.sh/?frame=3769&view=chase&car=95#explore) |

Every view above opens the same frame. [Look down from the drone](https://cars.krish.sh/?frame=3769&view=drone#explore) or [return to the film lens](https://cars.krish.sh/?frame=3769&view=lens#explore). **Share view** gives you a link with the car, frame and camera position. The [walkthrough](https://cars.krish.sh/#walkthrough) has a **View in 3D** button that hands you the camera mid-shot.

## Pull back through the lens

[![Blender viewport with the camera crane above the banking during the jump](docs/assets/crane.jpg)](https://cars.krish.sh/#behind)

In [Through the Lens](https://cars.krish.sh/#behind), the race freezes and the view pulls back through a monitor to reveal the camera filming the jump. Open `Second Unit.blend` on frame 216 to find the crane. The [edit](production/#through-the-lens) includes 65 captured Blender frames and the coordinates of the camera gate in each one.

[Compare six shots in Blender and the film](cameras/) · [Find a camera by timecode](tools/) · [How the cars move](production/) · [How the browser replay works](replay/)

## Film and project files

The large files live in [Releases](https://github.com/krishnerkar/cars-the-last-lap/releases/tag/v1.0.0). Pick the parts you want.

| Download | Inside |
| --- | --- |
| [Full race in 4K](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/The_Last_Lap_4K.mp4) | 10-bit HEVC, 24 fps, English captions, chapters and three audio mixes |
| [Blender projects](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/The_Last_Lap_Blender.zip) | Film, Free camera and Second Unit. Open in Blender 4.5 LTS with the [scene guide](blender/). |
| [Every Angle](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/Every_Angle_4K.mp4) · [Through the Lens](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/Through_the_Lens_4K.mp4) | A tour of the five cameras and a pullback into Blender, both in 4K |
| [Highlights](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/The_Last_Lap_Highlights_4K.mp4) · [On Board 95](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/On_Board_95_4K.mp4) · [Witness Cameras](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/Witness_Cameras_4K.mp4) | A one-minute edit, ten seconds on the hood and a view from the second unit |
| [On the Line](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/On_the_Line.flac) | The original score in lossless stereo |
| [Stills](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/The_Last_Lap_Stills.zip) · [Pullback plates](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/Through_the_Lens_Plates.zip) | Film frames, viewport comparisons, wallpapers and the sources for the 16-second edit |

## Run it locally

```sh
git clone https://github.com/krishnerkar/cars-the-last-lap.git
cd cars-the-last-lap
python3 tools/screen.py
```

Open [localhost on port 8080](http://127.0.0.1:8080/). The first run fetches the four web videos and the interactive scene, about 193 MB. It checks each file against the release hashes. After that, use `python3 tools/screen.py --offline`. For adaptive streaming up to 4K, see the [player guide](replay/).

[![The three leaders on the finish line](docs/assets/line.jpg)](https://cars.krish.sh/?frame=5881&car=43&view=orbit#explore)

[Credits and sources](CREDITS.md) · [Original preview](https://x.com/krishnerkar/status/2132120669861405155) · [Checksums](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/SHA256SUMS)

*Cars* and its characters belong to Disney and Pixar. This independent fan project is unaffiliated with either studio.
