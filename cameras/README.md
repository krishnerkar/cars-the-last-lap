# The camera book

[Back to the film](../) · [Choose a moment on the track](https://cars.krish.sh/#explore) · [Open in Blender](../blender/)

Select the gray frame to move a divider between the Blender viewport and the finished picture. Select the color frame to play the race from that instant. The link under the shot number puts the same camera in your hands.

| Shot | Blender | Film |
| --- | --- | --- |
| **028** Between two yellows<br>`00:52:05`<br>[1254 in 3D](https://cars.krish.sh/?frame=1254&view=lens#explore) | [![Blender view of Between two yellows](../web/frames/clay1254-960.webp)](https://cars.krish.sh/?frame=1254#inside) | [![Finished shot of Between two yellows](../web/frames/film1254-960.webp)](https://cars.krish.sh/?frame=1254#race) |
| **033** Two wheels<br>`01:00:04`<br>[1445 in 3D](https://cars.krish.sh/?frame=1445&view=lens#explore) | [![Blender view of Two wheels](../web/frames/clay1445-960.webp)](https://cars.krish.sh/?frame=1445#inside) | [![Finished shot of Two wheels](../web/frames/film1445-960.webp)](https://cars.krish.sh/?frame=1445#race) |
| **064** Running wide<br>`01:50:04`<br>[2645 in 3D](https://cars.krish.sh/?frame=2645&view=lens#explore) | [![Blender view of Running wide](../web/frames/clay2645-960.webp)](https://cars.krish.sh/?frame=2645#inside) | [![Finished shot of Running wide](../web/frames/film2645-960.webp)](https://cars.krish.sh/?frame=2645#race) |
| **096** Clearance<br>`02:37:00`<br>[3769 in 3D](https://cars.krish.sh/?frame=3769&view=lens#explore) | [![Blender view of Clearance](../web/frames/clay3769-960.webp)](https://cars.krish.sh/?frame=3769#inside) | [![Finished shot of Clearance](../web/frames/film3769-960.webp)](https://cars.krish.sh/?frame=3769#race) |
| **134** Left rear<br>`03:43:16`<br>[5369 in 3D](https://cars.krish.sh/?frame=5369&view=lens#explore) | [![Blender view of Left rear](../web/frames/clay5369-960.webp)](https://cars.krish.sh/?frame=5369#inside) | [![Finished shot of Left rear](../web/frames/film5369-960.webp)](https://cars.krish.sh/?frame=5369#race) |
| **144** Three wide<br>`04:00:22`<br>[5783 in 3D](https://cars.krish.sh/?frame=5783&view=lens#explore) | [![Blender view of Three wide](../web/frames/clay5783-960.webp)](https://cars.krish.sh/?frame=5783#inside) | [![Finished shot of Three wide](../web/frames/film5783-960.webp)](https://cars.krish.sh/?frame=5783#race) |

## Reading the tracks

[shots.csv](shots.csv) contains all 153 cuts. The first and last frames are inclusive. [film.csv](film.csv) records the evaluated camera for frames 1 through 6168. The remaining 12 frames of the 6180-frame movie are black. [unit.csv](unit.csv) covers the 288 frames in `Second Unit.blend`. [highlights.csv](highlights.csv) maps 29 pieces of the one-minute edit back to the race.

Each row gives the world position in metres, the rotation quaternion in **W, X, Y, Z** order and optical settings. The camera looks down its local negative Z axis with Y up. Lens and sensor widths are in millimetres. Focus is in metres. `shutter_frames` times 360 gives the shutter angle in degrees. `blur` and `dof` record whether motion blur and depth of field are enabled.

Frame 1 starts at zero. At 24 fps, `02:37:00` is 157 seconds, or `157 × 24 + 1 = 3769`. Camera 096 is using a 22.715 mm lens at f/2.62, focused 12.746 m away, with a 152.3° shutter. The camera holds McQueen near the centre while the grandstand sweeps behind him.

```sh
python3 tools/shot.py 02:37:00
python3 tools/shot.py --unit 216
python3 tools/shot.py --verify
```

Run from the repository root. [Extract the tracks from Blender or render a single frame](../tools/).
