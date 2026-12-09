# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

"""Generate Windows/macOS icon containers from the DEVSPACE PNG sources."""

from pathlib import Path
from struct import pack
import io

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
BRAND_DIRS = [ROOT / "configs" / "branding" / name for name in ("release", "twilight")]


def load_logo(brand_dir: Path, size: int = 1024) -> Image.Image:
    return Image.open(brand_dir / "logo1024.png").convert("RGBA").resize((size, size))


def save_ico(image: Image.Image, path: Path, sizes=(16, 24, 32, 48, 64, 128, 256)):
    frames = [image.resize((size, size), Image.Resampling.LANCZOS) for size in sizes]
    frames[-1].save(path, format="ICO", sizes=[(s, s) for s in sizes], append_images=frames[:-1])


def save_icns(image: Image.Image, path: Path):
    # ICNS supports PNG-compressed icon entries. Writing the standard
    # 16/32/64/128/256/512/1024 set avoids a macOS-only build dependency.
    entries = [
        (b"icp4", 16),
        (b"icp5", 32),
        (b"icp6", 64),
        (b"ic07", 128),
        (b"ic08", 256),
        (b"ic09", 512),
        (b"ic10", 1024),
    ]
    chunks = []
    for kind, size in entries:
        buffer = io.BytesIO()
        image.resize((size, size), Image.Resampling.LANCZOS).save(buffer, "PNG")
        payload = buffer.getvalue()
        chunks.append(kind + pack(">I", len(payload) + 8) + payload)
    total = 8 + sum(len(chunk) for chunk in chunks)
    path.write_bytes(b"icns" + pack(">I", total) + b"".join(chunks))


def document_icon(size: int, accent=(240, 179, 91, 255)) -> Image.Image:
    image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    pad = round(size * 0.18)
    page = (pad, round(size * 0.1), size - pad, size - round(size * 0.1))
    draw.rounded_rectangle(page, radius=round(size * 0.06), fill=(247, 248, 250, 255))
    fold = round(size * 0.1)
    draw.polygon(
        [
            (page[2] - fold, page[1]),
            (page[2], page[1] + fold),
            (page[2] - fold, page[1] + fold),
        ],
        fill=(218, 224, 231, 255),
    )
    mark_size = round(size * 0.24)
    mark_x = round(size * 0.36)
    mark_y = round(size * 0.42)
    draw.rounded_rectangle(
        (mark_x, mark_y, mark_x + mark_size, mark_y + mark_size),
        radius=round(size * 0.05),
        fill=(17, 22, 30, 255),
    )
    draw.rectangle(
        (
            mark_x + round(mark_size * 0.25),
            mark_y + round(mark_size * 0.24),
            mark_x + round(mark_size * 0.52),
            mark_y + round(mark_size * 0.54),
        ),
        fill=accent,
    )
    draw.rectangle(
        (
            mark_x + round(mark_size * 0.62),
            mark_y + round(mark_size * 0.24),
            mark_x + round(mark_size * 0.74),
            mark_y + round(mark_size * 0.76),
        ),
        fill=(98, 215, 197, 255),
    )
    return image


def save_watermark(path: Path, logo: Image.Image, width=164, height=314):
    canvas = Image.new("RGB", (width, height), (17, 22, 30))
    icon = logo.resize((92, 92), Image.Resampling.LANCZOS)
    mask = Image.new("L", (92, 92), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, 91, 91), radius=20, fill=255)
    canvas.paste(icon, ((width - 92) // 2, 78), mask)
    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype("segoeuib.ttf", 14)
    except OSError:
        font = ImageFont.load_default()
    label = "DEVSPACE"
    box = draw.textbbox((0, 0), label, font=font)
    draw.text(
        ((width - (box[2] - box[0])) / 2, 188),
        label,
        font=font,
        fill=(233, 238, 245),
    )
    draw.text((28, 212), "development workspace", font=ImageFont.load_default(), fill=(139, 150, 165))
    canvas.save(path, format="BMP")


for brand_dir in BRAND_DIRS:
    logo = load_logo(brand_dir)
    save_ico(logo, brand_dir / "firefox.ico")
    save_ico(logo, brand_dir / "firefox64.ico")
    save_ico(logo, brand_dir / "pbmode.ico")
    save_icns(logo, brand_dir / "firefox.icns")
    save_ico(document_icon(256), brand_dir / "document.ico")
    save_ico(document_icon(256, (196, 181, 253, 255)), brand_dir / "document_pdf.ico")
    save_watermark(brand_dir / "wizWatermark.bmp", logo)

print("DEVSPACE ICO/ICNS/BMP assets generated.")
