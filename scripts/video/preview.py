"""Trusted, watermarked editing media. No uploaded preview is served as-is."""

import base64
import io
import json
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont


def watermark(out):
    # Set type at 3x for smooth edges after rotation and video subsampling.
    scale = 3
    face = (
        Path(__file__).resolve().parents[2]
        / "src/server/commerce/invoice-fonts/Capriola-Regular.ttf"
    )
    tile = Image.new("RGBA", (1300 * scale, 1300 * scale))
    draw = ImageDraw.Draw(tile)
    font = ImageFont.truetype(str(face), 12 * scale)
    for row, y in enumerate(range(25, 1300, 131)):
        for x in range(0, 1500, 212):
            draw.text(
                ((x - 85 * (row % 2)) * scale, y * scale),
                "Vizha Invites  ·  Preview",
                font=font,
                anchor="mm",
                fill=(71, 34, 25, 88),
                stroke_width=2,
                stroke_fill=(255, 245, 231, 60),
            )
    tile = tile.rotate(23, resample=Image.Resampling.BICUBIC)
    tile = tile.crop(tuple(n * scale for n in (380, 170, 920, 1130)))
    caption = Image.new("RGBA", tile.size)
    draw = ImageDraw.Draw(caption)
    draw.rounded_rectangle(
        tuple(n * scale for n in (113, 900, 427, 934)),
        radius=17 * scale,
        fill=(44, 20, 29, 158),
    )
    draw.text(
        (270 * scale, 916 * scale),
        "Watermark removed after payment",
        font=ImageFont.truetype(str(face), 15 * scale),
        fill=(255, 250, 244, 239),
        anchor="mm",
    )
    Image.alpha_composite(tile, caption).resize(
        (540, 960), Image.Resampling.LANCZOS
    ).save(out)


def write_layout(root, t, rows, out):
    # Only expose the validated lettering tracks and web fonts, never source paths.
    sources, fonts = {}, []
    encoded_bytes = 0
    for spec in t["fonts"]:
        path = spec["path"]
        if path not in sources:
            with TTFont(root / path, recalcTimestamp=False) as font:
                stream = io.BytesIO()
                font.flavor = "woff"
                font.save(stream)
            encoded_bytes += 4 * ((stream.tell() + 2) // 3)
            if encoded_bytes > 10 * 1024**2:
                return False
            sources[path] = {
                "data": base64.b64encode(stream.getvalue()).decode("ascii"),
                "license": (root / (path[:-4] + "-ofl.txt")).read_text(),
            }
        fonts.append(
            dict(
                id=spec["id"],
                source=list(sources).index(path),
                weight=spec.get("weight", 400),
            )
        )
    motion = (
        json.loads((root / "motion.json").read_text())
        if t["profile"] == "motion.v1"
        else {}
    )
    layout = dict(
        layers=rows,
        fonts=fonts,
        sources=list(sources.values()),
        titles=motion.get("titles", {}),
        surface=motion.get("surface"),
    )
    text = json.dumps(layout, separators=(",", ":"), allow_nan=False)
    if len(text) > 10 * 1024**2:
        return False
    out.write_text(text)
    return True
