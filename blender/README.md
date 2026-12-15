# The Last Lap in Blender

[Watch](https://cars.krish.sh/) · [Download both scenes](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/The_Last_Lap_Blender.zip) · [Find a frame](https://github.com/krishnerkar/cars-the-last-lap/tree/main/cameras)

Unzip the archive and open `The Last Lap.blend` with Blender 4.5 LTS. It opens on McQueen’s jump at frame **3769**. All images and sounds are packed. Both files can open with Auto Run Python Scripts disabled. A GPU is optional.

## Start on the track

Press Numpad 0 to leave the camera and orbit the scene. Press it again to return. Shift + Left Arrow takes you to frame 1. On a laptop, the View menu also has a Cameras submenu. The first text block in each Blender file is a short guide.

| Scene | Where to look |
| --- | --- |
| Film | 153 numbered cameras bound to markers. The shot list is in the Text Editor and in `Shots.csv`. |
| Free camera | The same 36-car field over the first 6,048 frames. The scene has no automatic camera cuts. |
| Second Unit | Two separate studies of the wall impact and the jump. Open `Second Unit.blend` to see the physical rigs and their monitors. |

### Change the angle

1. Switch from **Film** to **Free camera** in the scene selector at the top right.
2. In Scene Properties, choose the camera field. Search for **95**, **86** or **43** to find the three mounts on each car.
3. Choose **Hood**, **Chase** or **Drone**. Start on frame 1445 for the wall pass or 5783 for the home straight.
4. To try another angle, move the camera child on its animated mount. Save the result as a new file.

### Find the crane

The short film [Through the Lens](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/Through_the_Lens_4K.mp4) looks out through camera 096, backs away from the monitor and shows the crane.

`Second Unit.blend` opens on frame **216**. That is frame **204** of the short. The race action here has settled at frame **3765** of Film. Collection 24 contains the crane, head and monitor. Collection 25 contains the witness cameras. Compare *In the air* with *Through the lens* to see the extra lift over the arm.

| Second Unit frames | Race action |
| --- | --- |
| 1–120 | The camera follows No. 33 at the wall. The impact comes to rest at race frame 3233½. |
| 121–288 | McQueen clears the pileup. The second lens circles the camera filming him. |

## Sound and finishing

In Film, channel 18 in the Sequencer plays the final stereo mix. Mute it before turning on the editable tracks on channels 1–17. The original stems run through frame 6048. The Free camera scene has three alternative mixes. Keep one enabled at a time.

The race runs at 24 fps. The continuous action ends on frame 6048. The aerial move continues through 6168. The final half second in the movie is black. The project contains animation, light, materials and reference points for the fireworks. The finished movie adds compositing, fireworks, the closing fade and the black tail. Blender’s solid view simplifies particles and reflections.

**F12** renders a still. Cycles opens in CPU mode for portability. To use GPU Compute, choose a compatible device under Preferences → System and select it in Render Properties. The output folders are relative to each project. A complete render writes thousands of 16-bit PNG files, so check available space first.

[Camera tools](https://github.com/krishnerkar/cars-the-last-lap/tree/main/tools) · [Production notes](https://github.com/krishnerkar/cars-the-last-lap/tree/main/production) · [Credits](https://github.com/krishnerkar/cars-the-last-lap/blob/main/CREDITS.md)
