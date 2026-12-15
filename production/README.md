# From the banking to the edit

[The film](../) · [Camera tracks](../cameras/) · [Blender files](../blender/) · [Interactive replay](../replay/)

## The race

[![The field on the banking on the first lap](../docs/assets/orbit-792.jpg)](https://cars.krish.sh/?frame=792&view=orbit&car=95&az=0.19&el=0.84&zoom=3.37&x=0&y=0.05#explore)

[Open the high camera](https://cars.krish.sh/?frame=792&view=orbit&car=95&az=0.19&el=0.84&zoom=3.37&x=0&y=0.05#explore). The lead cars and the rest of the pack are moving on one clock. At [the wreck](https://cars.krish.sh/?frame=3541&view=drone#explore), the blocking has to leave a path through the spinning cars. A few frames either way will change whether that path is open.

The [track](driving/course.py) expresses a position as distance along the oval and distance across it. [Velocity](driving/velocity.py) fits the speed between chosen positions. [Blocking](driving/block.py) places the field, setting up overtakes, the incident and the chase.

The crash mixes choreography and simulation. The two cars in the air have planned trajectories. [The contact solve](driving/crash.py) uses Pymunk for the rest of the incident on the local bank plane. [Motion](driving/motion.py) calculates chassis and wheel poses, then [spring](driving/spring.py) corrects support and suspension over the transition to the apron. [Acting](driving/acting.py) stores the eye, lid and mouth cues separately.

### Rebuild the motion

Run from the repository root. The example uses Python 3.11. The versions below match the verification run.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install numpy==2.4.6 scipy==1.17.1 pymunk==6.11.1
python production/driving/crash.py
python production/driving/motion.py
python production/driving/spring.py
python tools/check_motion.py --incident
```

[incident.npz](edit/incident.npz) contains 1,901 samples for 33 cars and 149 contacts. A new solve writes `incident-test.npz` alongside it, leaving the released inputs intact. To use the supplied contacts, skip `crash.py` and omit `--incident`.

The two motion passes write `unsprung.npz` and `action.npz` to `production/edit`. Each archive has ten arrays per car. The three leaders have half-frame keys. The remaining 33 cars have whole-frame keys and two additional samples around the jump in race time at 4062–4063. The check hashes the decoded values, names, shapes and types. Exact floating-point comparisons can vary across platforms.

The Blender projects already contain the baked animation. Rebuilding an array in this folder keeps the existing Blender animation intact.

## Through the Lens

[![The camera rig for the jump in Blender](../docs/assets/crane.jpg)](https://cars.krish.sh/#behind)

The middle of [the 16-second pullback](https://cars.krish.sh/#behind) is a recording of the Blender viewport. Each frame includes the measured corners of the camera rectangle. [gate.py](pullback/gate.py) projects the full-resolution image into that rectangle and samples the moving view three times per exposure. [cut.py](pullback/cut.py) joins those 65 frames to the film and second-unit renders, then cuts the sound on a separate clock. There are exactly 2,000 stereo samples per film frame at 48 kHz.

Download the [plates](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/Through_the_Lens_Plates.zip) and unzip at the repository root. Check that `Pullback/gate/0190.png` is present. In the environment above, with FFmpeg and its libx264 encoder on your PATH, run the following.

```sh
python -m pip install soundfile==0.14.0 opencv-python-headless==5.1.0.95
python production/pullback/cut.py
```

The result is `build/pullback/Through_the_Lens_4K.mp4`, 384 frames at 3840 × 2160. Output bytes can differ by encoder build. Compare with the [released cut](https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/Through_the_Lens_4K.mp4).
