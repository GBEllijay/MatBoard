#!/usr/bin/env python3
"""Launcher icons and splash screens from the Advantage AppIcon.

The adaptive icon sits on #12243A, the AppIcon's own navy, so the square art has no
faint seam against the background. The splash keeps the app background #071422.
"""
from PIL import Image, ImageDraw
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png"
RES = ROOT / "android/app/src/main/res"
NAVY = (0x07, 0x14, 0x22, 255)
ICON_NAVY = (0x12, 0x24, 0x3A, 255)

icon = Image.open(SRC).convert("RGBA")

def circle(img):
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).ellipse((0, 0, img.size[0] - 1, img.size[1] - 1), fill=255)
    out = img.copy()
    out.putalpha(mask)
    return out

# Legacy launcher icons (48dp) and adaptive foreground (108dp canvas).
legacy = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
for density, size in legacy.items():
    folder = RES / f"mipmap-{density}"
    folder.mkdir(parents=True, exist_ok=True)
    square = icon.resize((size, size), Image.LANCZOS)
    square.convert("RGB").save(folder / "ic_launcher.png")
    circle(square).save(folder / "ic_launcher_round.png")
    canvas_size = int(round(size * 108 / 48))
    canvas = Image.new("RGBA", (canvas_size, canvas_size), ICON_NAVY)
    # Keep the art inside the adaptive safe zone (the middle 66dp of 108dp).
    art = int(round(canvas_size * 0.62))
    small = icon.resize((art, art), Image.LANCZOS)
    off = (canvas_size - art) // 2
    canvas.paste(small, (off, off))
    canvas.save(folder / "ic_launcher_foreground.png")

(RES / "values/ic_launcher_background.xml").write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#12243A</color>\n</resources>\n'
)
(RES / "drawable/ic_launcher_background.xml").write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">\n    <solid android:color="#12243A" />\n</shape>\n'
)
v24 = RES / "drawable-v24/ic_launcher_foreground.xml"
if v24.exists():
    v24.unlink()

# Splash: navy with the logo centered at about 38% of the short side.
splash = {
    "drawable": (480, 320),
    "drawable-port-mdpi": (320, 480), "drawable-port-hdpi": (480, 800), "drawable-port-xhdpi": (720, 1280),
    "drawable-port-xxhdpi": (960, 1600), "drawable-port-xxxhdpi": (1280, 1920),
    "drawable-land-mdpi": (480, 320), "drawable-land-hdpi": (800, 480), "drawable-land-xhdpi": (1280, 720),
    "drawable-land-xxhdpi": (1600, 960), "drawable-land-xxxhdpi": (1920, 1280),
}
for folder, (w, h) in splash.items():
    (RES / folder).mkdir(parents=True, exist_ok=True)
    img = Image.new("RGBA", (w, h), NAVY)
    side = int(round(min(w, h) * 0.38))
    logo = icon.resize((side, side), Image.LANCZOS)
    img.paste(logo, ((w - side) // 2, (h - side) // 2))
    img.convert("RGB").save(RES / folder / "splash.png")
print("icons and splash written")
