"""Small input tests. No real designs, files, customers or network access."""

import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import warnings
from zipfile import ZipFile, ZipInfo

from intake import extract, unique
from renderer import Invalid, resolve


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
