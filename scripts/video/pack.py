"""Reproducible ZIP writer. Run on a prepared export, never the Premiere folder."""

from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
from shutil import copyfileobj
import sys


def pack(root, out):
    files = sorted(root.rglob("*"))
    if any(f.is_symlink() for f in files) or root in out.resolve().parents:
        raise ValueError("Use a separate output file and regular assets.")
    with ZipFile(out, "x") as archive:
        for file in files:
            if not file.is_file():
                continue
            item = ZipInfo(file.relative_to(root).as_posix())
            item.external_attr = 0o100600 << 16
            if file.suffix in (".json", ".txt", ".ttf"):
                item.compress_type = ZIP_DEFLATED
            with file.open("rb") as src, archive.open(item, "w") as dest:
                copyfileobj(src, dest, 1024 * 1024)


if __name__ == "__main__":
    pack(Path(sys.argv[1]).resolve(), Path(sys.argv[2]))
