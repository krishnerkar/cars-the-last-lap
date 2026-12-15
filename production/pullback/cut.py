"""Assemble Through the Lens in 4K from the release plates, viewport and soundtrack."""

from pathlib import Path
import numpy as np
import json, math, subprocess as sp
import soundfile as sf
import gate

BASE = Path(__file__).resolve().parents[2]
P = BASE / "build/pullback"
race = BASE / "Pullback/Race.mp4"
second = BASE / "Pullback/Crane.mp4"
out = P / "Through_the_Lens_4K.mp4"
scratch = P / "short.work.mp4"
wave = P / "short.wav"
reel = P / "gate.mkv"
# One-based frame numbers on the original reels, inclusive.
# The two stream-copy trims remove the first 3,588 and 354 frames.
cuts = [
    ("race", 3601, 3614),
    ("race", 3636, 3649),
    ("race", 3664, 3683),
    ("second", 355, 393),
    ("second", 410, 499),
    ("gate", 190, 254),
    ("second", 565, 706),
]


def mix():
    pcm, hz = sf.read(BASE / "Pullback/mix.wav", dtype="float64")
    assert hz == 48000 and pcm.shape == (36 * 48000, 2)
    trim = 2000
    left = pcm[306 * trim : 690 * trim]
    right = pcm[322 * trim : 706 * trim]
    f = np.arange(len(left)) / trim + 306
    # Cut into the last impact. Close the 16-frame trim during the tire wash before the horns.
    t = np.clip((f - 373) / 18, 0, 1)
    t = t * t * (3.0 - 2.0 * t) * math.pi / 2
    mix = np.cos(t[:, None]) * left + np.sin(t[:, None]) * right
    mix[:1100] *= np.sin(np.linspace(0, math.pi / 2, 1100)[:, None]) ** 2
    trail = 21800
    mix[-trail:] *= np.cos(np.linspace(0, math.pi / 2, trail)[:, None]) ** 2
    assert mix.shape == (768000, 2)
    mix *= min(1.09, 0.845 / np.abs(mix).max())
    sf.write(wave, mix, hz, subtype="PCM_24")


def render():
    assert sum(b - a + 1 for _, a, b in cuts) == 384
    com = [
        "ffmpeg",
        "-v",
        "warning",
        "-nostdin",
        "-xerror",
        "-stats_period",
        "4",
        "-progress",
        P / "edit.status",
        "-y",
        "-filter_complex_threads",
        "4",
    ]
    graph = []
    for idx, (key, a, b) in enumerate(cuts):
        n = b - a + 1
        # Seek into each 10-bit film exactly at a frame start and discard the padding outside the edit.
        t = (a - {"race": 3589, "second": 355, "gate": 190}[key]) / 24
        com += [
            "-threads",
            "2",
            "-ss",
            f"{t:.8f}",
            "-t",
            f"{(n + 1) / 24:.8f}",
            "-i",
            {"race": race, "second": second, "gate": reel}[key],
        ]
        graph.append(
            f"[{idx}:v]trim=end_frame={n},settb=1/24000,setpts=N*1000,setsar=1,pad=3840:2160:(ow-iw)/2:(oh-ih)/2:black,format=yuv420p10le[v{idx}]"
        )
    graph.append(
        "".join(f"[v{i}]" for i in range(len(cuts)))
        + f"concat=n={len(cuts)}:v=1:a=0,settb=1/24000,setpts=N*1000,fade=out:start_frame=373:nb_frames=10,scale=iw:ih:flags=lanczos+accurate_rnd+full_chroma_int:in_range=tv:out_range=tv:in_color_matrix=bt709:out_color_matrix=bt709:sws_dither=ed,format=yuv420p[v]"
    )
    com += [
        "-i",
        wave,
        "-filter_complex",
        ";".join(graph),
        "-map",
        "[v]",
        "-map",
        f"{len(cuts)}:a:0",
        "-map_chapters",
        "-1",
        "-map_metadata",
        "-1",
        "-r",
        "24",
        "-fps_mode",
        "cfr",
        "-c:v",
        "libx264",
        "-profile:v",
        "high",
        "-level:v",
        "5.1",
        "-preset",
        "slow",
        "-threads:v",
        "8",
        "-crf",
        "13",
        "-maxrate",
        "72M",
        "-bufsize",
        "96M",
        "-refs",
        "4",
        "-bf",
        "3",
        "-g",
        "48",
        "-keyint_min",
        "8",
        "-force_key_frames",
        "expr:eq(n,14)+eq(n,28)+eq(n,48)+eq(n,87)+eq(n,276)",
        "-x264-params",
        "aq-mode=3:aq-strength=0.84:open-gop=0",
        "-pix_fmt",
        "yuv420p",
        "-color_primaries",
        "bt709",
        "-colorspace",
        "bt709",
        "-color_trc",
        "bt709",
        "-color_range",
        "tv",
        "-c:a",
        "aac",
        "-b:a",
        "320k",
        "-ar",
        "48000",
        "-ac",
        "2",
        "-movflags",
        "+faststart+write_colr",
        "-metadata",
        "title=Through the Lens",
        "-metadata",
        "artist=Krish Nerkar",
        "-video_track_timescale",
        "24000",
        scratch,
    ]
    sp.run(com, check=True)
    info = json.loads(
        sp.check_output(
            ["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", scratch]
        )
    )
    (P / "short.json").write_text(json.dumps(info, indent=2))
    v, a = info["streams"]
    assert (v["width"], v["height"], v["codec_name"], v["nb_frames"], v["r_frame_rate"]) == (
        3840,
        2160,
        "h264",
        "384",
        "24/1",
    )
    assert (
        v["pix_fmt"] == "yuv420p"
        and all(v[k] == "bt709" for k in ("color_primaries", "color_space", "color_transfer"))
        and a["channels"] == 2
        and abs(float(a["duration"]) - 16) < 0.005
    )
    print("Short", v["bit_rate"], info["format"]["size"])
    scratch.replace(out)


if __name__ == "__main__":
    if not (race.exists() and second.exists() and gate.negative.exists()):
        raise SystemExit("Unzip Through_the_Lens_Plates.zip at the root of the repository first.")
    P.mkdir(parents=True, exist_ok=True)
    gate.shoot()
    mix()
    render()
    print(out)
