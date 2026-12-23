"""Package plain WebExtension sources at the root. No signing or uploads."""

from pathlib import Path
import zipfile, hashlib, json

root = Path(__file__).resolve().parents[1]
ext = root / "extension"
manifest = json.loads((ext / "manifest.json").read_text())
expected = {
    "icon.svg",
    "background.js",
    "dom.js",
    "manifest.json",
    "popup.css",
    "popup.html",
    "popup.js",
    "setup.html",
    "setup.js",
}
if {p.name for p in ext.iterdir()} != expected:
    raise SystemExit("Unexpected extension files")
out = root / "dist"
out.mkdir(exist_ok=True)
archive = out / f"relayfox-{manifest['version']}-firefox.zip"
with zipfile.ZipFile(archive, "w") as z:
    for name in sorted(expected):
        p = ext / name
        if p.is_symlink():
            raise ValueError(name)
        z.writestr(
            zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0)),
            p.read_bytes(),
            zipfile.ZIP_DEFLATED,
        )
print(hashlib.sha256(archive.read_bytes()).hexdigest(), archive.name)
