"""Trusted v1 text compositor. Call only on validated private packages."""

import datetime as dt
import json, subprocess, unicodedata
from pathlib import Path
import cv2 as cv
import numpy as np
import regex
from PIL import Image, ImageDraw, ImageFont
from fontTools.ttLib import TTFont
import imageio_ffmpeg
import motion
from preview import watermark

cv.setNumThreads(2)


class Invalid(Exception):
    """Safe, actionable message for the uploader."""


def check(ok, message):
    if not ok:
        raise Invalid(message)


def clean(value, limit, name):
    check(
        isinstance(value, str)
        and len(value) <= 400
        and not regex.search(r"[\p{C}\p{Zl}\p{Zp}]", value),
        f"{name}: use one line of visible text.",
    )
    value = unicodedata.normalize("NFC", value.strip())
    check(
        len(regex.findall(r"\X", value)) <= limit,
        f"{name}: use at most {limit} characters.",
    )
    return value


def clock(value):
    if not value:
        return ""
    h, m = map(int, value.split(":"))
    return f"{h%12 or 12}:{m:02d} {'PM' if h>=12 else 'AM'}"


def resolve(fields, rows, values=None, overrides=None):
    values = values if values is not None else {f["id"]: f["sample"] for f in fields}
    overrides = overrides or {}
    check(
        set(values) == {f["id"] for f in fields}
        and set(overrides) <= {r["id"] for r in rows if r["override"]},
        "Check field and override IDs.",
    )
    data = {}
    for field in fields:
        key = field["id"]
        v = clean(values[key], field.get("maxLength", 10), key)
        check(v or not field["required"], f"{key}: required.")
        if v and field["type"] == "date":
            try:
                dt.date.fromisoformat(v)
            except ValueError:
                raise Invalid(f"{key}: enter a valid date.")
            check(
                bool(regex.fullmatch("[0-9]{4}-[0-9]{2}-[0-9]{2}", v)),
                f"{key}: use YYYY-MM-DD.",
            )
        if v and field["type"] == "time":
            check(
                regex.fullmatch("(?:[01][0-9]|2[0-3]):[0-5][0-9]", v),
                f"{key}: use HH:MM.",
            )
        data[key] = v
    result = {}
    for r in rows:
        key, fmt = r["id"], r["format"]
        v = data[r["field"]]
        if fmt == "cityTime":
            v = "   ·   ".join(filter(None, [v, clock(data[r["timeField"]])]))
        elif v and fmt == "initial":
            v = regex.match(r"\X", v)[0]
        elif fmt == "clock":
            v = clock(v)
        elif v and fmt != "plain":
            date = dt.date.fromisoformat(v)
            day = date.strftime("%A")
            long = f"{date.day} {date.strftime('%B %Y')}"
            v = dict(
                weekday=day,
                longDate=long,
                fullDate=day + ", " + long,
                upperDate=long.upper(),
            )[fmt]
        if v:
            v = r.get("prefix", "") + v + r.get("suffix", "")
        result[key] = clean(
            overrides.get(key, v),
            1 if r["motion"] == "engrave" else (100 if key in overrides else 300),
            key,
        )
    return result


def face(root, spec, pixels):
    font = ImageFont.truetype(str(root / spec["path"]), pixels, index=spec["index"])
    if "weight" in spec:
        try:
            axes = font.get_variation_axes()
        except OSError:
            raise Invalid("Use variable weight only on a variable font.")
        check(
            any(
                a["name"] == b"Weight"
                and a["minimum"] <= spec["weight"] <= a["maximum"]
                for a in axes
            ),
            "Unsupported variable font weight.",
        )
        font.set_variation_by_axes(
            [spec["weight"] if a["name"] == b"Weight" else a["default"] for a in axes]
        )
    return font


def plate(root, spec, r, text):
    clusters = regex.findall(r"\X", text)
    space = r["tracking"]
    for size in range(r["size"], r["minSize"] - 1, -1):
        font = face(root, spec, 2 * size)
        advance = font.getlength(text) + 2 * (len(clusters) - 1) * space
        if advance > r["maxWidth"] * 2:
            continue
        image = Image.new("L", (round(advance + 4 * size + 48), size * 6))
        draw = ImageDraw.Draw(image)
        stroke = r.get("stroke", 0)
        if not space:
            draw.text((2 * size, size), text, font=font, fill=255, stroke_width=stroke)
        else:
            prefix = ""
            for n, c in enumerate(clusters):
                prefix += c
                x = (
                    2 * size
                    + font.getlength(prefix)
                    - font.getlength(c)
                    + 2 * n * space
                )
                draw.text((round(x), size), c, font=font, fill=255, stroke_width=stroke)
        bounds = image.getbbox()
        if bounds and bounds[2] - bounds[0] <= 2 * r["maxWidth"]:
            mask = np.asarray(image.crop(bounds))
            return cv.GaussianBlur(
                cv.copyMakeBorder(mask, 54, 54, 54, 54, cv.BORDER_CONSTANT),
                (5, 5),
                0.72,
            )
    raise Invalid(r["id"] + ": shorten the wording to fit this design.")


def prepare(root, t, rows, words):
    fonts = {f["id"]: f for f in t["fonts"]}
    glyphs = {}
    masks = {}
    stamp = Image.new("L", (370, 370))
    for row in rows:
        key = row["id"]
        text = words[key]
        if not text:
            continue
        spec = fonts[row["font"]]
        if spec["path"] not in glyphs:
            with TTFont(root / spec["path"]) as font:
                glyphs[spec["path"]] = set(font.getBestCmap())
        check(
            all(ord(c) in glyphs[spec["path"]] for c in text),
            key + ": unsupported character for this font.",
        )
        if row["motion"] == "engrave":
            f = face(root, spec, row["size"])
            check(f.getlength(text) <= row["maxWidth"], key + ": initial too wide.")
            ImageDraw.Draw(stamp).text(
                (row["x"], row["y"]), text, font=f, anchor="mm", fill=255
            )
        else:
            mask = plate(root, spec, row, text)
            height, width = [
                (n - 108) * (1 + abs(row["drift"]) / 2) / 2 for n in mask.shape
            ]
            left = (
                row["x"] - width * {"left": 0, "center": 0.5, "right": 1}[row["align"]]
            )
            check(
                left >= 0
                and left + width <= 1080
                and row["y"] >= height / 2
                and row["y"] + height / 2 + (24 if row["motion"] == "rise" else 0)
                <= 1920,
                key + ": this line would be clipped.",
            )
            masks[key] = mask
    return masks, np.asarray(stamp).astype("f") / 255


def core(layer, row, mask, i):
    a, b, c, d = (row[k] for k in ["start", "hold", "release", "end"])
    u = (i - a) / (b - a) if i < b else (d - i) / (d - c) if i > c else 1.0
    amount = u * u * (3 - 2 * u)
    scale = (1 + row["drift"] * ((i - a) / (d - a) - 0.5)) * 0.5
    stamp = cv.resize(mask, None, fx=scale, fy=scale, interpolation=cv.INTER_AREA)
    if row["motion"] == "focus" and amount < 1:
        stamp = cv.GaussianBlur(stamp, (0, 0), 6 * (1 - amount))
    y = row["y"] + (24 * (1 - amount) if row["motion"] == "rise" else 0)
    x = (
        row["x"]
        + {"left": 1, "center": 0, "right": -1}[row["align"]]
        * (mask.shape[1] - 108)
        * scale
        * 0.5
    )
    motion.mark(layer, stamp, x, y, tuple(bytes.fromhex(row["color"][1:])), amount)


def delivery_rates(frames, fps, audio):
    # Allow for the MP4 container and encoder bursts below the 13 MiB file cap.
    # Bound CRF by the duration, reserving one second for the VBV buffer.
    seconds = frames / fps
    audio_kbps = 128 if audio else 0
    video_kbps = int((12 * 1024**2 * 8 / 1000 - audio_kbps * seconds) / (seconds + 1))
    return min(12000, video_kbps), audio_kbps


def render(
    root,
    out,
    values=None,
    overrides=None,
    proof=False,
    progress=lambda n: None,
    *,
    live=False,
    sample=None,
    delivery=False,
):
    import av

    t, fields, timeline = [
        json.loads((root / (key + ".json")).read_text())
        for key in ("template", "fields", "timeline")
    ]
    rows = [] if live else timeline["layers"]
    words = {} if live else resolve(fields["fields"], rows, values, overrides)
    masks, stamp = prepare(root, t, rows, words)
    effects = (
        json.loads((root / "motion.json").read_text())
        if t["profile"] == "motion.v1"
        else {}
    )
    surface = None if live else effects.get("surface")
    foreground = effects.get("occlusion")
    source = root / t["background"]
    cmd = [
        imageio_ffmpeg.get_ffmpeg_exe(),
        "-loglevel",
        "error",
        "-nostdin",
        "-y",
        "-protocol_whitelist",
        "file",
        "-threads",
        "2",
        "-f",
        "mov",
        "-i",
        str(source),
        "-f",
        "rawvideo",
        "-pix_fmt",
        "bgra",
        "-s",
        "1080x1920",
        "-r",
        str(t["fps"]),
        "-i",
        "pipe:0",
    ]
    if t["audio"]:
        cmd += ["-f", "wav", "-i", str(root / t["audio"])]
    filters = "[0:v][1:v]overlay=shortest=1:format=yuv420"
    if proof or live:
        watermark_path = out.parent / "preview-mark.png"
        if not watermark_path.exists():
            watermark(watermark_path)
        logo = 3 if t["audio"] else 2
        if sample is not None:
            # Both copies use the same resolved titles, timing and audio.
            check(proof and not live, "Only a lettered proof can have a sample.")
            filters += ",split=2[public][private];[public]scale=720:1280:flags=lanczos[sample];[private]"
        else:
            filters += ","
        filters += f"scale=540:960:flags=lanczos[small];[small][{logo}:v]overlay=shortest=1"
        cmd += [
            "-loop",
            "1",
            "-framerate",
            str(t["fps"]),
            "-i",
            str(watermark_path),
        ]
    cmd += ["-filter_complex", filters + "[out]"]
    encoding = [
        "-c:v",
        "libx264",
        "-preset",
        "fast",
        "-crf",
        "22" if delivery else "20" if live else "18" if proof else "15",
        *(["-g", str(t["fps"])] if live else []),
        "-threads",
        "4",
        "-pix_fmt",
        "yuv420p",
        "-colorspace",
        "bt709",
        "-color_primaries",
        "bt709",
        "-color_trc",
        "bt709",
        "-movflags",
        "+faststart",
    ]
    audio_rate = 256
    if delivery:
        rate, audio_rate = delivery_rates(t["frames"], t["fps"], t["audio"])
        encoding += ["-maxrate", f"{rate}k", "-bufsize", f"{rate}k"]
    if t["audio"]:
        encoding += ["-map", "2:a", "-c:a", "aac", "-b:a", f"{audio_rate}k"]
    cmd += ["-map", "[out]", *encoding, str(out)]
    if sample is not None:
        cmd += ["-map", "[sample]", *encoding, str(sample)]
    with av.open(
        str(source), format="mov", options={"protocol_whitelist": "file"}
    ) as video, subprocess.Popen(cmd, stdin=subprocess.PIPE) as encoder:
        try:
            for i, frame in enumerate(video.decode(video=0)):
                check(i < t["frames"], "Extra video frames.")
                layer = motion.shade_layer(i, effects)
                bg = None
                if surface and 0 <= i - surface["start"] < len(surface["matrices"]):
                    motion.engrave(
                        layer, stamp, surface["matrices"][i - surface["start"]]
                    )
                for row in rows:
                    if row["start"] <= i < row["end"] and row["id"] in masks:
                        fx = effects.get("titles", {}).get(row["id"])
                        if fx or (effects and row["motion"] == "focus"):
                            if bg is None and row["motion"] in (
                                "lamp",
                                "pool",
                                "silk",
                                "garden",
                            ):
                                bg = frame.to_ndarray(format="bgr24")
                            motion.title(bg, layer, row, masks[row["id"]], i, fx)
                        else:
                            core(layer, row, masks[row["id"]], i)
                if foreground and 0 <= i - foreground["start"] < len(
                    foreground["amount"]
                ):
                    motion.occlude(
                        layer,
                        frame.to_ndarray(format="bgr24"),
                        foreground["top"],
                        foreground["bottom"],
                        foreground["amount"][i - foreground["start"]],
                    )
                encoder.stdin.write(memoryview(layer))
                if i % t["fps"] == 0:
                    progress(i * 100 // t["frames"])
            check(i + 1 == t["frames"], "Missing video frames.")
            encoder.stdin.close()
            if encoder.wait():
                raise RuntimeError("Encoding failed")
        finally:
            if encoder.poll() is None:
                encoder.kill()
    return words
