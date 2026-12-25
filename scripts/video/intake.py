"""Private draft intake. No project files, external URLs, code or system fonts."""

from pathlib import Path
import hashlib, json, re, stat, subprocess, wave, zipfile, os, struct
import av, jsonschema
from PIL import Image
from renderer import Invalid, check, resolve, prepare

HERE = Path(__file__).resolve().parent
STANDARD = HERE.parents[1] / "docs/standards/video-template-v1"
MIB = 1024**2
MAX = 2048 * MIB
METADATA = {"template.json", "fields.json", "timeline.json"}


def scan(archive):
    database = os.environ.get("CLAMAV_DATABASE_DIR", ".local/clamav")
    cmd = [
        "clamscan",
        "--official-db-only=yes",
        "--fail-if-cvd-older-than=3",
        "--max-filesize=2048M",
        "--max-scansize=4000M",
        "--alert-exceeds-max=yes",
        "--no-summary",
    ]
    if Path(database).is_dir():
        cmd.append("--database=" + database)
    result = subprocess.run(cmd + [str(archive)], capture_output=True, timeout=240)
    check(result.returncode != 1, "The archive failed security scanning.")
    if (
        result.returncode
        or result.stderr
        or result.stdout.strip() != os.fsencode(archive) + b": OK"
    ):
        raise RuntimeError("Scanner unavailable or outdated")


def unique(pairs):
    check(len(pairs) == len(dict(pairs)), "Duplicate JSON key.")
    return dict(pairs)


def extract(archive, root):
    check(0 < archive.stat().st_size <= MAX, "ZIP size limit is 2 GiB.")
    with archive.open("rb") as file:
        check(file.read(4) == b"PK\x03\x04", "Choose a regular ZIP file.")
        # Bound memory before ZipFile builds the central directory in memory.
        file.seek(-22, 2)
        end = struct.unpack("<4s4H2IH", file.read(22))
        check(
            end[0] == b"PK\x05\x06"
            and end[1] == end[2] == end[7] == 0
            and end[3] == end[4] <= 64
            and end[5] <= MIB
            and end[5] + end[6] + 22 == archive.stat().st_size,
            "Use a single v1 ZIP with at most 64 files and no archive comment.",
        )
        check(
            end[6] < 20 or (file.seek(-42, 2) and file.read(4) != b"PK\x06\x07"),
            "ZIP64 is unsupported.",
        )
    inventory = {}
    with zipfile.ZipFile(archive) as z:
        check(1 <= len(z.filelist) <= 64, "Too many entries. Use at most 64.")
        total = 0
        for item in z.infolist():
            name = item.orig_filename
            check(
                name in METADATA
                or name == "motion.json"
                or name in ("preview.mp4", "thumbnail.webp")
                or re.fullmatch(
                    r"(Media/[a-z0-9-]+\.mp4|Audio/[a-z0-9-]+\.wav|Fonts/[a-z0-9-]+\.(ttf|txt))",
                    name,
                ),
                "Unexpected ZIP entry. Use only declared v1 assets at the ZIP root.",
            )
            check(
                name == item.filename
                and name not in inventory
                and stat.S_IFMT(item.external_attr >> 16) in (0, stat.S_IFREG)
                and not item.flag_bits & 1
                and item.compress_type in (0, 8),
                "Duplicate, encrypted or unsupported ZIP entry.",
            )
            cap = (
                MIB
                if name in METADATA or name == "motion.json"
                else (
                    32 * MIB
                    if name.startswith("Fonts/") or name.endswith("webp")
                    else MAX
                )
            )
            check(
                0 < item.file_size <= cap and total + item.file_size <= 2 * MAX,
                name + ": invalid file size.",
            )
            dest = root / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            digest = hashlib.sha256()
            with z.open(item) as data, dest.open("xb") as out:
                while True:
                    chunk = data.read(MIB)
                    if not chunk:
                        break
                    total += len(chunk)
                    check(
                        total <= 2 * MAX and out.tell() + len(chunk) <= item.file_size,
                        "Expanded size limit exceeded.",
                    )
                    digest.update(chunk)
                    out.write(chunk)
                check(out.tell() == item.file_size, name + ": incomplete file.")
            inventory[name] = {"bytes": item.file_size, "sha256": digest.hexdigest()}
    return inventory


def metadata(root, inventory):
    check(
        METADATA <= set(inventory),
        "Missing template.json, fields.json or timeline.json.",
    )
    docs = []
    for name in ("template", "fields", "timeline"):
        try:
            doc = json.loads(
                (root / (name + ".json")).read_bytes().decode("utf8"),
                object_pairs_hook=unique,
                parse_constant=lambda _: check(False, "Non-finite number."),
            )
        except (ValueError, RecursionError):
            raise Invalid(name + ".json: invalid UTF-8 JSON.")
        schema = json.loads(
            (STANDARD / "schemas" / (name + ".schema.json")).read_text()
        )
        error = next(jsonschema.Draft7Validator(schema).iter_errors(doc), None)
        if error:
            raise Invalid(
                name + ".json: check " + error.json_path[:100] + " against v1.0.0."
            )
        docs.append(doc)
    t, form, timeline = docs
    fields = form["fields"]
    rows = timeline["layers"]
    scenes = timeline["scenes"]
    check(
        t["frames"] <= 300 * t["fps"] and t["locales"] == ["en-IN"],
        "Only English films up to 5 minutes are supported.",
    )
    expected = METADATA | {t["background"], t["preview"], t["thumbnail"]}
    if t["audio"]:
        expected.add(t["audio"])
    for f in t["fonts"]:
        check(
            f["index"] == 0 and f["path"].endswith(".ttf"),
            "Only standalone TrueType faces are supported.",
        )
        notice = f["path"][:-4] + "-ofl.txt"
        expected.update((f["path"], notice))
        check(
            notice in inventory
            and inventory[notice]["bytes"] <= 65536
            and "SIL OPEN FONT LICENSE" in (root / notice).read_text("utf8").upper(),
            "Include a matching OFL notice for each font.",
        )
        with (root / f["path"]).open("rb") as font:
            check(font.read(4) == b"\x00\x01\x00\x00", "Invalid TrueType file.")
    if t["profile"] == "motion.v1":
        expected.add("motion.json")
    check(
        expected == set(inventory),
        "ZIP contents must match the media and fonts in template.json.",
    )
    for data in (fields, scenes, rows, t["fonts"]):
        check(len(data) == len({r["id"] for r in data}), "Duplicate ID.")
    starts = [s["start"] for s in scenes]
    check(
        starts == sorted(set(starts)) and starts[0] == 0 and starts[-1] < t["frames"],
        "Invalid scene sequence.",
    )
    types = {f["id"]: f["type"] for f in fields}
    used = set()
    for f in fields:
        check(
            f["type"] != "photo"
            and (f["use"] != "wording" or f["type"] in ("text", "character")),
            "Only text, character, date and time fields are supported.",
        )
    for row in rows:
        key = row["id"]
        check(row["kind"] == "text", key + ": photo layers are unsupported.")
        fmt = row["format"]
        accepted = (
            {"text", "character"}
            if fmt in ("initial", "plain")
            else (
                {"text"}
                if fmt == "cityTime"
                else {"time"} if fmt == "clock" else {"date"}
            )
        )
        check(
            types.get(row["field"]) in accepted
            and row["font"] in {f["id"] for f in t["fonts"]},
            key + ": check the font and field type.",
        )
        used.add(row["field"])
        check(("timeField" in row) == (fmt == "cityTime"), key + ": check timeField.")
        if fmt == "cityTime":
            check(types.get(row["timeField"]) == "time", key + ": unknown time field.")
            used.add(row["timeField"])
        a, b, c, d = [row[k] for k in ("start", "hold", "release", "end")]
        check(
            0 <= a <= b < c <= d <= t["frames"] and row["minSize"] <= row["size"],
            key + ": invalid timing or size.",
        )
        check(
            12 <= row["minSize"] <= row["size"] <= 240 and row["tracking"] >= 0,
            key + ": unsupported size or tracking.",
        )
        if row["motion"] != "engrave":
            check(
                0 <= row["x"] <= 1080 and 0 <= row["y"] <= 1920,
                key + ": invalid master coordinates.",
            )
        if t["profile"] == "core.v1":
            check(
                row["motion"] in ("still", "fade", "rise", "focus")
                and (row["motion"] != "still" or (a == b and c == d)),
                key + ": unsupported core motion.",
            )

    check(used == set(types), "Every field must be used.")
    if t["profile"] == "motion.v1":
        validate_motion(root, rows, t["frames"])
    words = resolve(fields, rows)
    prepare(root, t, rows, words)
    return t, fields, rows


def video(path, t, half=False, output=False, *, sample=False):
    size = (720, 1280) if sample else (540, 960) if half else (1080, 1920)
    with av.open(
        str(path),
        format="mov",
        options={"protocol_whitelist": "file", "enable_drefs": "0"},
    ) as movie:
        check(
            len(movie.streams.video) == 1
            and len(movie.streams) == 1 + int(output and bool(t["audio"])),
            path.name + ": unexpected streams.",
        )
        s = movie.streams.video[0]
        check(
            s.codec_context.name == "h264"
            and (s.width, s.height) == size
            and s.start_time == 0
            and s.frames == t["frames"]
            and s.average_rate == t["fps"]
            and s.format.name == "yuv420p"
            and s.colorspace == s.color_primaries == s.color_trc == 1
            and s.sample_aspect_ratio in (None, 1),
            path.name
            + ": check portrait dimensions, Rec.709, H.264, frame count and fps.",
        )
        n = 0
        for frame in movie.decode(video=0):
            check(
                not frame.interlaced_frame
                and (frame.width, frame.height) == size
                and frame.pts * frame.time_base * t["fps"] == n,
                path.name + ": invalid frame timing or dimensions.",
            )
            n += 1
        check(n == t["frames"], path.name + ": truncated media.")
        if output and t["audio"]:
            a = movie.streams.audio[0]
            check(
                a.codec_context.name == "aac"
                and a.channels == 2
                and a.rate == 48000
                and abs(a.start_time * a.time_base * t["fps"]) <= 1
                and abs(a.duration * a.time_base * t["fps"] - n) <= 1,
                "Check export audio alignment.",
            )


def validate(archive, root):
    scan(archive)
    try:
        inventory = extract(archive, root)
        t, fields, rows = metadata(root, inventory)
        with Image.open(root / t["thumbnail"], formats=["WEBP"]) as cover:
            check(
                cover.size == (540, 960) and cover.n_frames == 1,
                "Use a static 540 × 960 WebP cover.",
            )
            cover.load()
        if t["audio"]:
            with wave.open(str(root / t["audio"])) as audio:
                check(
                    audio.getnchannels() == 2
                    and audio.getframerate() == 48000
                    and audio.getsampwidth() in (2, 3)
                    and abs(audio.getnframes() * t["fps"] - 48000 * t["frames"])
                    <= 48000,
                    "Check stereo 48 kHz WAV format and duration.",
                )
                audio.setpos(audio.getnframes() - 1)
                check(
                    len(audio.readframes(1)) == 2 * audio.getsampwidth(),
                    "Truncated audio.",
                )
        video(root / t["background"], t)
        video(root / t["preview"], t, True)
    except (
        zipfile.BadZipFile,
        ValueError,
        wave.Error,
        EOFError,
        av.error.FFmpegError,
        Image.UnidentifiedImageError,
        struct.error,
        RecursionError,
    ):
        raise Invalid("Damaged ZIP, cover or media. Re-export the package.")
    return t, fields, rows, inventory


def validate_motion(root, rows, frames):
    effects = json.loads((root / "motion.json").read_text(), object_pairs_hook=unique)
    schema = json.loads((STANDARD / "schemas/motion.schema.json").read_text())
    error = next(jsonschema.Draft7Validator(schema).iter_errors(effects), None)
    if error:
        raise Invalid("motion.json: check " + error.json_path[:100])
    titles = effects["titles"]
    check(
        set(titles)
        == {
            r["id"]
            for r in rows
            if r["motion"] not in ("still", "rise", "fade", "focus", "engrave")
        },
        "Check animated layer IDs.",
    )
    for r in rows:
        if r["id"] in titles:
            fx = titles[r["id"]]
            check(
                0 <= fx["origin"] < r["end"]
                and all(
                    len(fx[k]) == r["end"] - r["start"]
                    for k in ("shadow", "reveal")
                    if k in fx
                )
                and 200 <= r["y"] <= 1720
                and r["align"] == "center",
                "Check title track and position for " + r["id"],
            )
        if r["motion"] == "engrave":
            surface = effects.get("surface")
            check(
                surface
                and r["start"] == surface["start"]
                and r["end"] == surface["start"] + len(surface["matrices"])
                and r["x"] <= 370
                and r["y"] <= 370,
                "Check tracked engraving surface.",
            )
    for curve in effects.get("shades", []) + (
        [effects["occlusion"]] if "occlusion" in effects else []
    ):
        check(
            curve["start"] + len(curve["amount"]) <= frames,
            "Motion curve exceeds film duration.",
        )
    if "occlusion" in effects:
        check(
            effects["occlusion"]["bottom"] - effects["occlusion"]["top"] >= 56,
            "Invalid foreground bounds.",
        )
