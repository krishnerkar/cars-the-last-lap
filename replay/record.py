"""Print Every Angle from the running local player, one browser frame at a time."""

import argparse
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

here = Path(__file__).resolve().parent
dest = here.parent / "build/record"
args = argparse.ArgumentParser(description=__doc__)
args.add_argument("--url", default="http://127.0.0.1:8080/")
args.add_argument("--web", type=Path, default=here.parent / "web/assets")
args.add_argument("--sample", type=int, nargs="+")
args.add_argument("--small", action="store_true")
args.add_argument("--only", choices=["race", "film", "end"])
args.add_argument("--redo", action="store_true")
args.add_argument("--output", type=Path, default=dest)
options = args.parse_args()
guide = (here / "gesture.js").read_text()
js = (options.web / "cinema.js").read_text()
path = js[js.index("  function walkthroughPose") : js.index("  const movieFrame")]
module = (
    (options.web / "deck.js").read_text()
    + "\n"
    + path
    + "\n"
    + (here / "record.js").read_text()
)
ratio = 1 if options.small else 3
out = options.output / ("draft" if options.small else "frames")
out.mkdir(exist_ok=True, parents=True)


def engine(browser, kind):
    p = browser.new_page(
        viewport={"width": 1280, "height": 720}, device_scale_factor=ratio
    )
    p.set_default_timeout(35000)
    p.on("pageerror", lambda e: print(e.stack[:370], flush=True))
    p.on(
        "console",
        lambda m: print(m.text[:200], flush=True) if m.type == "error" else None,
    )
    if kind == "race":
        p.route(
            "**/deck.js",
            lambda r: r.fulfill(body=module, content_type="text/javascript"),
        )
    p.goto(
        options.url
        + {
            "race": "?frame=3513&view=lens#explore",
            "film": "?frame=3453#race",
            "end": "",
        }[kind]
    )
    p.evaluate(
        'async()=>{await document.fonts.ready;await document.querySelector("picture img").decode()}'
    )
    if kind == "race":
        p.wait_for_function(
            '()=>window.record3 && document.querySelector("#space").dataset.state==="live"'
        )
        p.wait_for_timeout(280)
    elif kind == "film":
        p.wait_for_selector("#quality select", state="visible")
        p.evaluate(
            '()=>{const v=document.querySelector("#screen video");v.pause();v.controls=false}'
        )
        p.select_option("#quality select", "wide")
        p.wait_for_function(
            '()=>{const v=document.querySelector("#screen video");return v.readyState>=2 && v.videoWidth===3840}'
        )
        p.evaluate('()=>{document.querySelector("#screen video").pause()}')
        print(
            "Film",
            p.evaluate(
                '()=>{const v=document.querySelector("#screen video");return [v.videoWidth,v.videoHeight,v.currentTime]}'
            ),
        )
    p.add_style_tag(
        content="*,*::before,*::after{animation:none!important;transition:none!important;outline:none!important}#screen .waiting{display:none!important}#cameraBank button[aria-pressed=true] img{outline:1.5px solid var(--ice)!important}"
    )
    return p


def printframe(p, i, kind):
    if kind == "race":
        f, v, w, h = p.evaluate("q=>window.record3(...q)", [i, ratio])
        assert (w, h) == (1280 * ratio, 720 * ratio), (w, h)
    elif kind == "film":
        frame = 3453 + i - (156 if i >= 496 else 0)
        pts = p.evaluate(
            """f=>new Promise((resolve,reject)=>{
    const v=document.querySelector('#screen video');
    v.pause();
    const timer=setTimeout(()=>reject(Error('Film frame unavailable')),4000);
    const tick=(now,{mediaTime})=>{clearTimeout(timer);resolve(mediaTime)};
    v.requestVideoFrameCallback(tick);
    v.currentTime=(f-.5)/24;
  })""",
            frame,
        )
        assert abs(pts * 24 + 1 - frame) < 0.01, (pts, frame)
    p.evaluate(guide, i)
    p.screenshot(
        path=out / f"{i:04}.jpg", type="jpeg", quality=99, scale="device", timeout=30000
    )


def capture():
    t0 = time.monotonic()
    frames = options.sample or list(range(696))
    if not options.redo:
        frames = [i for i in frames if not (out / f"{i:04}.jpg").exists()]
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            channel="chrome",
            headless=True,
            args=["--mute-audio", "--disable-background-networking", "--no-first-run"],
        )
        for kind, fn in [
            ("race", lambda i: 60 <= i < 496),
            ("film", lambda i: i < 60 or 496 <= i < 616),
            ("end", lambda i: 616 <= i < 696),
        ]:
            if options.only and options.only != kind:
                continue
            which = list(filter(fn, frames))
            if not which:
                continue
            p = engine(browser, kind)
            for j, i in enumerate(which):
                printframe(p, i, kind)
                if j % 24 == 0 or options.sample or j == len(which) - 1:
                    print(kind, i, round(time.monotonic() - t0, 2), flush=True)
            p.close()
        browser.close()


if __name__ == "__main__":
    capture()
