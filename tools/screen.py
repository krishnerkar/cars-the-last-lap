"""Get the films and the 3D race by digest and preview the site on loopback.

Examples
    python3 tools/screen.py
    python3 tools/screen.py --adaptive --port 8090
    python3 tools/screen.py --from-dir ~/Downloads --install-only
    python3 tools/screen.py --offline --check
"""

import argparse
from functools import partial
import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import shutil
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen
import zipfile

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
MEDIA = WEB / "media"
RELEASE = "https://github.com/krishnerkar/cars-the-last-lap/releases/download/v1.0.0/"
FILES = json.loads(Path(__file__).with_name("media.json").read_text())
BLOCK = 1024 * 1024


def digest(path):
    state = hashlib.sha256()
    with path.open("rb") as file:
        while data := file.read(BLOCK):
            state.update(data)
    return state.hexdigest()


def local(name):
    file = MEDIA / name
    if file.is_symlink() or file.resolve() != file or not file.is_relative_to(MEDIA):
        raise SystemExit(f"Unsafe media path {name}")
    return file


def missing(group):
    needed = []
    for name, expected in FILES[group]["entries"].items():
        file = local(name)
        if not file.exists():
            needed.append(name)
        elif digest(file) != expected:
            raise SystemExit(f"{name} differs from the release. Move it aside to reinstall.")
    return needed


def install(group, folder=None, offline=False):
    bundle = FILES[group]
    needed = missing(group)
    if not needed:
        print(f"Checked all {len(bundle['entries'])} files in {group}.")
        return
    name = bundle["name"]
    if offline and not folder:
        raise SystemExit(f"Missing {len(needed)} files. Supply {name} with --from-dir.")
    with TemporaryDirectory(dir=ROOT) as tmp:
        if folder:
            archive = folder.expanduser() / name
            if not archive.is_file():
                raise SystemExit(f"Cannot find {archive}")
        else:
            archive = Path(tmp) / name
            print(f"Downloading {name} from GitHub Releases…", flush=True)
            with urlopen(
                Request(RELEASE + name, headers={"User-Agent": "LastLapScreening/1.0"}),
                timeout=90,
            ) as response:
                with archive.open("xb") as file:
                    shutil.copyfileobj(response, file, BLOCK)
        if digest(archive) != bundle["sha256"]:
            raise SystemExit(f"Invalid SHA-256 for {name}")
        with zipfile.ZipFile(archive) as source:
            if sorted(source.namelist()) != sorted(bundle["entries"]):
                raise SystemExit("Unexpected media list")
            for entry in needed:
                target = local(entry)
                target.parent.mkdir(parents=True, exist_ok=True)
                stage = Path(tmp) / "next"
                with source.open(entry) as data, stage.open("xb") as dest:
                    shutil.copyfileobj(data, dest, BLOCK)
                if digest(stage) != bundle["entries"][entry]:
                    raise SystemExit(f"Damaged media file {entry}")
                if target.exists():
                    raise SystemExit(f"File appeared while installing {entry}")
                stage.rename(target)
        print(f"Installed and checked {len(needed)} files.")


class Screening(SimpleHTTPRequestHandler):
    """Serve only the web folder. Support single byte ranges, including Safari's probe."""

    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".avif": "image/avif",
        ".vtt": "text/vtt",
        ".m4s": "video/mp4",
        ".m3u8": "application/vnd.apple.mpegurl",
        ".woff2": "font/woff2",
        ".mp4": "video/mp4",
        ".m4a": "audio/mp4",
        ".bin": "application/octet-stream",
        ".webp": "image/webp",
        ".js": "application/javascript",
    }
    adaptive = False

    def list_directory(self, path):
        self.send_error(404)
        return None

    def send_head(self):
        from io import BytesIO

        self.remaining = None
        path = Path(self.translate_path(self.path)).resolve()
        if not path.is_relative_to(WEB):
            self.send_error(404)
            return None
        if path in (WEB, WEB / "index.html", WEB / "fpv"):
            page = (WEB / "index.html").read_bytes()
            if self.adaptive:
                page = page.replace(b"<body data-progressive ", b"<body ")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(page)))
            self.end_headers()
            return BytesIO(page)
        if path.suffix.lower() not in (".mp4", ".m4s", ".m4a") or not path.is_file():
            return super().send_head()
        size = path.stat().st_size
        first, last = 0, size - 1
        match = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        if match and any(match.groups()):
            a, b = match.groups()
            first = int(a) if a else max(0, size - int(b))
            if a and b:
                last = min(last, int(b))
            if first > last:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return None
            self.send_response(206)
            self.send_header("Content-Range", f"bytes {first}-{last}/{size}")
        else:
            self.send_response(200)
        self.remaining = last - first + 1
        self.send_header("Content-Type", self.guess_type(str(path)))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(self.remaining))
        self.end_headers()
        file = path.open("rb")
        file.seek(first)
        return file

    def copyfile(self, source, outputfile):
        try:
            if self.remaining is None:
                return super().copyfile(source, outputfile)
            while self.remaining > 0:
                block = source.read(min(65536, self.remaining))
                if not block:
                    break
                outputfile.write(block)
                self.remaining -= len(block)
        except (ConnectionResetError, BrokenPipeError):
            pass

    def log_message(self, fmt, *args):
        if not args or len(args) < 2 or str(args[1]).startswith(("4", "5")):
            super().log_message(fmt, *args)


def main():
    cli = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    cli.add_argument("--port", type=int, default=8080)
    cli.add_argument(
        "--adaptive", action="store_true", help="Also install and serve all four HLS renditions."
    )
    cli.add_argument("--from-dir", type=Path, help="Read the release ZIPs from this directory.")
    cli.add_argument("--offline", action="store_true", help="Never contact GitHub.")
    cli.add_argument(
        "--check",
        action="store_true",
        help="Verify installed files without downloading or serving.",
    )
    cli.add_argument("--install-only", action="store_true")
    args = cli.parse_args()
    for group in ["web", "scene", "streaming"] if args.adaptive else ["web", "scene"]:
        install(group, None if args.check else args.from_dir, args.offline or args.check)
    if args.check or args.install_only:
        return
    Screening.adaptive = args.adaptive
    handler = partial(Screening, directory=str(WEB))
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        print(f"http://127.0.0.1:{server.server_port}/  ·  Ctrl-C to close", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
