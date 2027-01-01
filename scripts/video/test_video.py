"""Small input tests. No real designs, files, customers or network access."""

import json
import os
import shutil
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import warnings
from zipfile import ZipFile, ZipInfo

from intake import extract, unique
from renderer import Invalid, resolve, delivery_rates


class IntakeTests(unittest.TestCase):
    def reject_entries(self, names):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            with warnings.catch_warnings(), ZipFile(root / "upload.zip", "w") as z:
                warnings.simplefilter("ignore", UserWarning)
                for name in names:
                    z.writestr(name, b"example")
            with self.assertRaises(Invalid):
                extract(root / "upload.zip", root / "assets")

    def test_missing_visible_fields_never_fall_back_to_a_sample(self):
        from process import purchased_values

        fields = [dict(id=k, sample="sample") for k in ("name", "city", "time")]
        rows = [
            dict(id="title", field="name"),
            dict(id="location", field="city", timeField="time"),
        ]
        request = dict(values={"name": "Meera"}, overrides={"location": "Our home"})
        self.assertEqual(purchased_values(fields, rows, request)["name"], "Meera")
        with self.assertRaises(Invalid):
            purchased_values(
                fields, rows, dict(values={"name": "Meera", "city": "Chennai"})
            )
        with self.assertRaises(Invalid):
            purchased_values(
                fields, rows, dict(values={}, overrides=request["overrides"])
            )

    def test_delivery_budget(self):
        for seconds in (1, 15, 65, 300):
            for audio in (True, False):
                video, sound = delivery_rates(seconds * 30, 30, audio)
                self.assertGreater(video, 0)
                self.assertEqual(bool(sound), audio)
                self.assertLessEqual(
                    ((seconds + 1) * video + seconds * sound) * 1000 / 8, 12 * 1024**2
                )

    @unittest.skipUnless(
        os.environ.get("VIZHA_REAL_CLAMAV") == "true",
        "requires current ClamAV definitions",
    )
    def test_purchased_video(self):
        import av
        import imageio_ffmpeg
        import numpy as np
        from PIL import Image
        from pack import pack
        from process import process

        with TemporaryDirectory() as directory:
            root = Path(directory)
            export = root / "export"
            (export / "Fonts").mkdir(parents=True)
            (export / "Media").mkdir()
            fonts = (
                Path(__file__).resolve().parents[2]
                / "src/server/commerce/invoice-fonts"
            )
            shutil.copy(fonts / "Capriola-Regular.ttf", export / "Fonts/test.ttf")
            shutil.copy(fonts / "capriola-OFL.txt", export / "Fonts/test-ofl.txt")
            Image.new("RGB", (540, 960)).save(export / "thumbnail.webp")
            for path, size in [
                ("Media/base.mp4", "1080x1920"),
                ("preview.mp4", "540x960"),
            ]:
                subprocess.run(
                    [
                        imageio_ffmpeg.get_ffmpeg_exe(),
                        "-loglevel",
                        "error",
                        "-f",
                        "lavfi",
                        "-i",
                        f"color=black:size={size}:rate=24:duration=1",
                        "-vf",
                        "setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709",
                        "-c:v",
                        "libx264",
                        "-pix_fmt",
                        "yuv420p",
                        "-colorspace",
                        "bt709",
                        "-color_primaries",
                        "bt709",
                        "-color_trc",
                        "bt709",
                        str(export / path),
                    ],
                    check=True,
                    timeout=30,
                )
            template = dict(
                specVersion="1.0.0",
                templateKey="test.film",
                revision=1,
                title="Test film",
                profile="core.v1",
                locales=["en-IN"],
                width=1080,
                height=1920,
                fps=24,
                frames=24,
                background="Media/base.mp4",
                audio=None,
                fonts=[dict(id="test", path="Fonts/test.ttf", index=0)],
                preview="preview.mp4",
                thumbnail="thumbnail.webp",
            )
            fields = [
                dict(
                    id="name",
                    use="personal",
                    group="Test",
                    label="Name",
                    type="text",
                    required=True,
                    sample="I",
                    maxLength=40,
                )
            ]
            layer = dict(
                id="title",
                field="name",
                start=0,
                hold=0,
                release=24,
                end=24,
                motion="still",
                x=540,
                y=960,
                kind="text",
                format="plain",
                font="test",
                size=80,
                minSize=48,
                tracking=0,
                maxWidth=1000,
                align="center",
                color="#ffffff",
                drift=0,
                override=False,
            )
            timeline = dict(
                scenes=[dict(id="first", start=0, label="Title")], layers=[layer]
            )
            for name, data in [
                ("template", template),
                ("fields", dict(fields=fields)),
                ("timeline", timeline),
            ]:
                (export / (name + ".json")).write_text(json.dumps(data))
            pack(export, root / "source.zip")
            (root / "request.json").write_text(
                json.dumps({"values": {"name": "Meera and Anand"}})
            )
            report = process(root, "order")
            self.assertEqual((report["width"], report["height"]), (1080, 1920))
            self.assertLess((root / "final.mp4").stat().st_size, 13 * 1024**2)
            with av.open(str(root / "final.mp4")) as film:
                frame = next(film.decode(video=0)).to_ndarray(format="gray")
                self.assertEqual(frame.shape, (1920, 1080))
                # The purchased line spans the centre. The one-letter sample cannot.
                y, x = np.where(frame > 150)
                self.assertGreater(x.max() - x.min(), 400)
                self.assertLess(np.abs(y - 960).max(), 90)

    def test_reject_unsafe_archive(self):
        for name in (
            "../escape",
            "/tmp/absolute",
            "Media/../../bad",
            "Media\\film.mp4",
            "run.py",
            "inner.zip",
            "image.svg",
            "__MACOSX/file",
        ):
            with self.subTest(name=name):
                self.reject_entries([name])
        self.reject_entries(["template.json", "template.json"])
        link = ZipInfo("preview.mp4")
        link.external_attr = 0o120777 << 16
        self.reject_entries([link])
        self.reject_entries([f"Media/file{i}.mp4" for i in range(65)])

    def test_duplicate_json_keys(self):
        with self.assertRaises(Invalid):
            json.loads('{"id":"a","id":"b"}', object_pairs_hook=unique)

    def test_binding_and_overrides(self):
        fields = [
            dict(
                id="name", type="text", sample="A\u0301da", required=True, maxLength=10
            ),
            dict(id="date", type="date", sample="2027-01-14", required=True),
        ]
        rows = [
            dict(id=key, field=field, override=True, format=fmt, motion="fade")
            for key, field, fmt in [
                ("one", "name", "plain"),
                ("two", "name", "initial"),
                ("three", "date", "weekday"),
            ]
        ]
        self.assertEqual(
            resolve(fields, rows), dict(one="Áda", two="Á", three="Thursday")
        )
        self.assertEqual(
            resolve(fields, rows, overrides={"one": "", "two": "Q"}),
            dict(one="", two="Q", three="Thursday"),
        )
        for values in (
            {"name": "", "date": "2027-01-14"},
            {"name": "ok", "date": "2027-02-30"},
            {"name": "unbound"},
        ):
            with self.assertRaises(Invalid):
                resolve(fields, rows, values)
        with self.assertRaises(Invalid):
            resolve(fields, rows, overrides={"other": "unknown"})


if __name__ == "__main__":
    unittest.main()
