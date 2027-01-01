"""One isolated validation and proof job. The supervisor owns storage and credentials."""

from pathlib import Path
import json, sys, os, subprocess
import av
import imageio_ffmpeg
from intake import validate, video, Invalid, scan
from renderer import render
from preview import write_layout


def project(data, keys):
    return [{key: item[key] for key in keys.split()} for item in data]


def match_cover(folder):
    """For older approvals, find the chosen shot in the newly rendered sample."""
    import numpy as np
    from PIL import Image

    with Image.open(folder / "approved.webp", formats=["WEBP"]) as cover:
        target = np.asarray(cover.convert("RGB").resize((72, 128)), dtype=np.int16)
    best = None
    distance = 255
    with av.open(str(folder / "sample.mp4"), format="mov") as film:
        for frame in film.decode(video=0):
            tiny = frame.reformat(width=72, height=128, format="rgb24").to_ndarray()
            score = np.abs(target - tiny).mean()
            if score < distance:
                best, distance = frame, score
    if best is None or distance > 12:
        raise Invalid("Could not match the approved cover. Review the sample again.")
    best.to_image().resize((360, 640)).save(folder / "cover.webp", quality=88)


def make_clip(folder, start=0, duration=None):
    """Only the frames and audio in the selected interval may leave Admin."""
    source = folder / "sample.mp4"
    with av.open(str(source), format="mov", options={"protocol_whitelist": "file"}) as movie:
        stream = movie.streams.video[0]
        fps = int(stream.average_rate)
        seconds = stream.frames // fps
        audio = bool(movie.streams.audio)
    if duration is None:
        if seconds < 5:
            return None
        duration = min(seconds, 8)
    if (type(start) is not int or type(duration) is not int or start < 0
            or not 5 <= duration <= 10 or start + duration > seconds):
        raise Invalid("Choose 5 to 10 seconds within the sample.")
    out = folder / "clip.mp4"
    # Accurate input seeking with re-encoding discards preceding keyframes.
    subprocess.run([
        imageio_ffmpeg.get_ffmpeg_exe(), "-nostdin", "-loglevel", "error",
        "-protocol_whitelist", "file", "-ss", str(start), "-f", "mov", "-i", str(source),
        "-t", str(duration), "-map", "0:v:0", "-map", "0:a:0?", "-map_metadata", "-1",
        "-map_chapters", "-1", "-c:v", "libx264", "-crf", "16", "-preset", "fast",
        "-threads", "4", "-pix_fmt", "yuv420p", "-colorspace", "bt709",
        "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "aac",
        "-b:a", "192k", "-movflags", "+faststart", str(out),
    ], check=True, timeout=120)
    video(out, dict(fps=fps, frames=duration * fps, audio=audio), output=True, sample=True)
    return dict(start=start, duration=duration)


def purchased_values(fields, rows, request):
    # Only a layer explicitly approved for independent editing can hide a field.
    # Never substitute a sample for any visible line, including secondary times.
    overrides = request.get("overrides", {})
    values = request.get("values")
    used = set()
    for row in rows:
        if row["id"] in overrides:
            continue
        used.add(row["field"])
        if "timeField" in row:
            used.add(row["timeField"])
    if not isinstance(values, dict) or set(values) != used:
        raise Invalid("The saved fields do not match the purchased video.")
    return {f["id"]: values[f["id"]] if f["id"] in used else f["sample"] for f in fields}


def process(folder, mode="both"):
    if mode == "check":
        # Test scanner freshness and actual encoder availability without touching customer files.
        probe = folder / "probe.txt"
        probe.write_text("Vizha video delivery runtime check")
        scan(probe)
        encoders = subprocess.check_output(
            [imageio_ffmpeg.get_ffmpeg_exe(), "-hide_banner", "-encoders"], timeout=10
        )
        if b"libx264 " not in encoders or b" aac " not in encoders:
            raise RuntimeError("Missing delivery encoders")
        return {"ready": True}
    if mode == "clip":
        selection = json.loads((folder / "request.json").read_text())
        return {"selection": make_clip(folder, **selection)}
    root = folder / "assets"
    t, fields, rows, inventory = validate(folder / "source.zip", root)
    if mode == "order":
        request = json.loads((folder / "request.json").read_text())
        final = folder / "final.mp4"
        render(
            root, final, purchased_values(fields, rows, request),
            request.get("overrides"), proof=False, live=False, delivery=True,
        )
        video(final, t, output=True)
        return {"key": t["templateKey"], "revision": t["revision"], "width": 1080, "height": 1920}
    if mode in ("both", "live"):
        layout = folder / "layout.json"
        if write_layout(root, t, rows, layout):
            live = folder / "live.mp4"
            render(root, live, live=True)
            video(live, t, True, True)
        elif mode == "live":
            raise Invalid("The live layout exceeds 10 MiB. Use the saved proof.")
    if mode == "live":
        return {"key": t["templateKey"], "revision": t["revision"]}
    request = json.loads((folder / "request.json").read_text()) or {}
    proof = folder / "proof.mp4"
    sample = folder / "sample.mp4"
    words = render(
        root, proof, request.get("values"), request.get("overrides"),
        proof=True, sample=sample
    )
    video(proof, t, True, True)
    video(sample, t, output=True, sample=True)
    if mode == "sample":
        match_cover(folder)
    form = dict(
        fps=t["fps"],
        frames=t["frames"],
        revision=t["revision"],
        fields=project(fields, "id label group type required sample"),
        layers=project(rows, "id field start override"),
    )
    for field in form["fields"]:
        field["value"] = request.get("values", {}).get(field["id"], field["sample"])
    for layer in form["layers"]:
        layer["replacement"] = request.get("overrides", {}).get(layer["id"])
        layer["resolved"] = words[layer["id"]]
    return dict(
        key=t["templateKey"],
        selection=make_clip(folder),
        form=form,
        hasLayout=(folder / "layout.json").is_file(),
        inventory=inventory,
        engine="video-v1.0.0",
        locale="en-IN",
        reviewer=request.get("actor"),
    )


if __name__ == "__main__":
    os.umask(0o077)
    folder = Path(sys.argv[1])
    try:
        result = process(folder, sys.argv[2] if len(sys.argv) > 2 else "both")
    except Invalid as error:
        result = {"error": str(error)}
    (folder / "result.json").write_text(json.dumps(result, allow_nan=False))
