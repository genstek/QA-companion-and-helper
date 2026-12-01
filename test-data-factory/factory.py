#!/usr/bin/env python3
"""Reproducible test data for the 50 MB total image size limit.

Standard library only. Every image is a valid PNG of an exact byte size:
a small solid-colour square (so a tester can tell images apart by colour)
padded with a private ancillary chunk ("qaPd") filled with seeded
pseudo-random bytes. Decoders ignore ancillary chunks, so the image still
opens everywhere, and the random padding does not compress, so the size
does not depend on how a document is zipped. Images are stored
uncompressed (ZIP_STORED) inside the generated DOCX for the same reason.

Usage:
  python3 test-data-factory/factory.py list
  python3 test-data-factory/factory.py build boundary-above [--out DIR]
  python3 test-data-factory/factory.py build --all [--out DIR]
  python3 test-data-factory/factory.py png 1048576 image.png [--color red]
  python3 test-data-factory/factory.py cases-json [--check]
"""

from __future__ import annotations

import argparse
import hashlib
import json
import random
import struct
import sys
import zipfile
import zlib
from pathlib import Path
from xml.sax.saxutils import escape

import limit_rule

HERE = Path(__file__).resolve().parent
CASES_JSON = HERE / "cases.json"
DEFAULT_OUT = HERE / "out"

L_BIN = limit_rule.LIMITS["binary"]  # 52,428,800
L_DEC = limit_rule.LIMITS["decimal"]  # 50,000,000
MIB = 1024 * 1024

COLORS = {
    "red": (220, 38, 38),
    "green": (22, 163, 74),
    "blue": (37, 99, 235),
    "orange": (234, 88, 12),
    "purple": (124, 58, 237),
    "teal": (13, 148, 136),
    "magenta": (219, 39, 119),
    "olive": (101, 113, 28),
}
COLOR_NAMES = list(COLORS)

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
PAD_CHUNK = b"qaPd"  # ancillary, private, reserved bit clear, safe to copy
SIDE_PX = 32


# --------------------------------------------------------------------------- PNG

def _chunk(kind: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(kind + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", crc)


def _base_png_parts(color: str) -> tuple[bytes, bytes, bytes]:
    r, g, b = COLORS[color]
    ihdr = _chunk(b"IHDR", struct.pack(">IIBBBBB", SIDE_PX, SIDE_PX, 8, 2, 0, 0, 0))
    row = b"\x00" + bytes((r, g, b)) * SIDE_PX
    idat = _chunk(b"IDAT", zlib.compress(row * SIDE_PX, 9))
    iend = _chunk(b"IEND", b"")
    return PNG_SIGNATURE + ihdr, idat, iend


def min_png_size(color: str = "red") -> int:
    head, idat, iend = _base_png_parts(color)
    return len(head) + len(idat) + len(iend) + 12  # + empty padding chunk


def make_png(size: int, color: str = "red", seed: int = 0) -> bytes:
    """Return a valid PNG of exactly `size` bytes."""
    head, idat, iend = _base_png_parts(color)
    pad_len = size - (len(head) + len(idat) + len(iend) + 12)
    if pad_len < 0:
        raise ValueError(f"{size} bytes is below the minimum PNG size {min_png_size(color)}")
    padding = random.Random(seed).randbytes(pad_len)
    data = head + _chunk(PAD_CHUNK, padding) + idat + iend
    assert len(data) == size
    return data


def make_image(size: int, kind: str = "valid", color: str = "red", seed: int = 0) -> bytes:
    """valid: a decodable PNG; truncated: the first `size` bytes of a larger PNG
    (signature intact, data cut off); empty: zero bytes."""
    if kind == "valid":
        return make_png(size, color, seed)
    if kind == "truncated":
        return make_png(size * 2, color, seed)[:size]
    if kind == "empty":
        if size != 0:
            raise ValueError("an empty image has size 0")
        return b""
    raise ValueError(f"unknown image kind {kind!r}")


# ------------------------------------------------------------------------- cases

def split_evenly(total: int, count: int) -> list[int]:
    base, rest = divmod(total, count)
    return [base] * (count - 1) + [base + rest]


def case_definitions() -> list[dict]:
    """Boundary datasets. Sizes are bytes, in document order.
    The tc05-* cases are the files of TC-05 in the submission document."""
    return [
        {
            "id": "tc05-over",
            "title": "TC-05 tc05_over: 4 x 12.0 MB, 5.0 MB, 1.0 MB",
            "purpose": "Image 5 crosses 50 MB; image 6 (smaller) follows it. Expected: images 1-4 kept.",
            "sizes": [12_000_000] * 4 + [5_000_000, 1_000_000],
        },
        {
            "id": "tc05-below",
            "title": "TC-05 tc05_below: 20,000,000 + 29,999,999 = 49,999,999 bytes",
            "purpose": "One byte below the limit. Expected: both images kept.",
            "sizes": [20_000_000, 29_999_999],
        },
        {
            "id": "tc05-exact",
            "title": "TC-05 tc05_exact: 20,000,000 + 30,000,000 = 50,000,000 bytes",
            "purpose": "Exactly at the limit. Expected: both images kept.",
            "sizes": [20_000_000, 30_000_000],
        },
        {
            "id": "tc05-above",
            "title": "TC-05 tc05_above: 20,000,000 + 30,000,001 = 50,000,001 bytes",
            "purpose": "One byte above the limit. Expected: image 2 dropped; if kept, the code counts in MiB.",
            "sizes": [20_000_000, 30_000_001],
        },
        {
            "id": "tc05-single",
            "title": "TC-05 tc05_single: one image of 50,000,001 bytes",
            "purpose": "One image larger than the limit on its own. Expected: item created, no image.",
            "sizes": [50_000_001],
        },
        {
            "id": "tc05-doc",
            "title": "TC-05 tc05_docA / tc05_docB: 2 x 25,000,000 bytes each",
            "purpose": "Build twice and upload as two documents in one session. Expected: each keeps both images.",
            "sizes": [25_000_000, 25_000_000],
        },
        {
            "id": "boundary-below",
            "title": "Total = limit - 1 byte",
            "purpose": "All images must be processed.",
            "sizes": split_evenly(L_BIN - 1, 6),
        },
        {
            "id": "boundary-exact",
            "title": "Total = limit exactly",
            "purpose": "Shows whether the limit is inclusive.",
            "sizes": split_evenly(L_BIN, 6),
        },
        {
            "id": "boundary-above",
            "title": "Total = limit + 1 byte",
            "purpose": "Only the last image must be dropped, silently.",
            "sizes": split_evenly(L_BIN + 1, 6),
        },
        {
            "id": "unit-discriminator",
            "title": "Total = 51,000,000 bytes (between 50,000,000 and 52,428,800)",
            "purpose": "Shows whether 50 MB means decimal or binary megabytes.",
            "sizes": split_evenly(51_000_000, 6),
        },
        {
            "id": "order-big-first",
            "title": "30 MiB, 25 MiB, 1 MiB",
            "purpose": "The second image crosses the limit; shows stop vs skip.",
            "sizes": [30 * MIB, 25 * MIB, 1 * MIB],
        },
        {
            "id": "order-small-first",
            "title": "1 MiB, 25 MiB, 30 MiB",
            "purpose": "Same images reversed; shows that 'first' means document order.",
            "sizes": [1 * MIB, 25 * MIB, 30 * MIB],
        },
        {
            "id": "single-oversized",
            "title": "1 MiB, 53,000,000 bytes, 2 MiB",
            "purpose": "One image alone is larger than the limit.",
            "sizes": [1 * MIB, 53_000_000, 2 * MIB],
        },
        {
            "id": "decimal-below",
            "title": "Total = 49,999,999 bytes",
            "purpose": "Decimal boundary, run if unit-discriminator shows decimal MB.",
            "sizes": split_evenly(L_DEC - 1, 6),
        },
        {
            "id": "decimal-exact",
            "title": "Total = 50,000,000 bytes",
            "purpose": "Decimal boundary, run if unit-discriminator shows decimal MB.",
            "sizes": split_evenly(L_DEC, 6),
        },
        {
            "id": "decimal-above",
            "title": "Total = 50,000,001 bytes",
            "purpose": "Decimal boundary, run if unit-discriminator shows decimal MB.",
            "sizes": split_evenly(L_DEC + 1, 6),
        },
        {
            "id": "html-positions",
            "title": "Two small images between three text paragraphs",
            "purpose": "Images keep their original position in an HTML Editor field.",
            "sizes": [200_000, 200_000],
        },
        {
            "id": "damaged-images",
            "title": "Valid, truncated, zero-byte and valid image",
            "purpose": "Damaged images must not break item creation.",
            "sizes": [1 * MIB, MIB // 2, 0, 1 * MIB],
            "kinds": ["valid", "truncated", "empty", "valid"],
        },
    ]


def cases_document() -> dict:
    interpretations = [
        limit_rule.interpretation_key(u, p, i) for u, p, i in limit_rule.all_interpretations()
    ]
    cases = []
    for case in case_definitions():
        sizes = case["sizes"]
        cases.append(
            {
                **case,
                "total": sum(sizes),
                "expected": limit_rule.expected_for_all(sizes),
            }
        )
    return {
        "generated_by": "python3 test-data-factory/factory.py cases-json",
        "limits": limit_rule.LIMITS,
        "assumption": limit_rule.interpretation_key(**limit_rule.ASSUMPTION),
        "interpretations": interpretations,
        "cases": cases,
    }


def cases_json_text() -> str:
    return json.dumps(cases_document(), indent=2) + "\n"


def get_case(case_id: str) -> dict:
    for case in cases_document()["cases"]:
        if case["id"] == case_id:
            return case
    raise KeyError(f"unknown case {case_id!r}; run 'factory.py list'")


# -------------------------------------------------------------------------- DOCX

W_NS = (
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
    'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" '
    'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
    'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'
)
EMU = 1_371_600  # 1.5 inch


def _para(text: str) -> str:
    return f'<w:p><w:r><w:t xml:space="preserve">{escape(text)}</w:t></w:r></w:p>'


def _image_para(n: int) -> str:
    return (
        "<w:p><w:r><w:drawing>"
        f'<wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="{EMU}" cy="{EMU}"/>'
        f'<wp:docPr id="{n}" name="IMG-{n:02d}"/>'
        '<wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>'
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
        f'<pic:pic><pic:nvPicPr><pic:cNvPr id="{n}" name="image{n}.png"/><pic:cNvPicPr/></pic:nvPicPr>'
        f'<pic:blipFill><a:blip r:embed="rIdImg{n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
        f'<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{EMU}" cy="{EMU}"/></a:xfrm>'
        '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>'
        "</a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>"
    )


def describe(label: str, color: str, kind: str, size: int) -> str:
    if kind == "valid":
        return f"{label} is a solid {color} square of exactly {size:,} bytes."
    return f"{label} is a deliberately damaged ({kind}) image file of {size:,} bytes."


def build_docx(path: Path, title: str, images: list[tuple[str, bytes, str]]) -> None:
    """images: (label, image bytes, sentence shown before the image) in document order."""
    body = [_para(title)]
    rels = []
    for n, (label, data, sentence) in enumerate(images, start=1):
        body.append(_para(f"Section {n}. {sentence}"))
        body.append(_image_para(n))
        rels.append(
            f'<Relationship Id="rIdImg{n}" '
            'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" '
            f'Target="media/image{n}.png"/>'
        )
    body.append(_para("End of document."))

    document = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        f"<w:document {W_NS}><w:body>{''.join(body)}"
        '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>'
    )
    content_types = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Default Extension="png" ContentType="image/png"/>'
        '<Override PartName="/word/document.xml" '
        'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
        "</Types>"
    )
    root_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" '
        'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" '
        'Target="word/document.xml"/></Relationships>'
    )
    doc_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        f"{''.join(rels)}</Relationships>"
    )

    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types)
        zf.writestr("_rels/.rels", root_rels)
        zf.writestr("word/document.xml", document)
        zf.writestr("word/_rels/document.xml.rels", doc_rels)
        for n, (_, data, _) in enumerate(images, start=1):
            zf.writestr(zipfile.ZipInfo(f"word/media/image{n}.png"), data, compress_type=zipfile.ZIP_STORED)


# ------------------------------------------------------------------------- build

def build_case(case_id: str, out_root: Path = DEFAULT_OUT) -> Path:
    case = get_case(case_id)
    out = out_root / case_id
    (out / "images").mkdir(parents=True, exist_ok=True)

    images = []
    manifest_images = []
    cumulative = 0
    kinds = case.get("kinds", ["valid"] * len(case["sizes"]))
    for n, (size, kind) in enumerate(zip(case["sizes"], kinds), start=1):
        color = COLOR_NAMES[(n - 1) % len(COLOR_NAMES)]
        label = f"IMG-{n:02d}"
        data = make_image(size, kind, color, seed=n)
        (out / "images" / f"{label}.png").write_bytes(data)
        cumulative += size
        images.append((label, data, describe(label, color, kind, size)))
        manifest_images.append(
            {
                "label": label,
                "color": color,
                "kind": kind,
                "bytes": size,
                "cumulative_bytes": cumulative,
                "sha256": hashlib.sha256(data).hexdigest(),
            }
        )

    docx_path = out / f"{case_id}.docx"
    build_docx(docx_path, f"Test document: {case['title']}", images)

    manifest = {
        "case": case_id,
        "title": case["title"],
        "purpose": case["purpose"],
        "total_bytes": case["total"],
        "docx": docx_path.name,
        "images": manifest_images,
        "expected": case["expected"],
        "assumption": limit_rule.interpretation_key(**limit_rule.ASSUMPTION),
    }
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    return out


# --------------------------------------------------------------------------- CLI

def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("list", help="list the boundary cases")

    p_build = sub.add_parser("build", help="build a case: PNG files, DOCX and manifest.json")
    p_build.add_argument("case", nargs="?")
    p_build.add_argument("--all", action="store_true")
    p_build.add_argument("--out", type=Path, default=DEFAULT_OUT)

    p_png = sub.add_parser("png", help="write one PNG of an exact size")
    p_png.add_argument("size", type=int)
    p_png.add_argument("path", type=Path)
    p_png.add_argument("--color", choices=COLOR_NAMES, default="red")

    p_json = sub.add_parser("cases-json", help="regenerate cases.json (used by the companion page)")
    p_json.add_argument("--check", action="store_true", help="fail if cases.json is out of date")

    args = parser.parse_args(argv)

    if args.cmd == "list":
        for case in cases_document()["cases"]:
            print(f"{case['id']:<20} {case['total']:>12,} bytes  {case['title']}")
        return 0

    if args.cmd == "build":
        ids = [c["id"] for c in case_definitions()] if args.all else [args.case]
        if ids == [None]:
            parser.error("give a case id or --all")
        for case_id in ids:
            print(f"built {build_case(case_id, args.out)}")
        return 0

    if args.cmd == "png":
        args.path.write_bytes(make_png(args.size, args.color))
        print(f"wrote {args.path} ({args.size:,} bytes)")
        return 0

    if args.cmd == "cases-json":
        text = cases_json_text()
        if args.check:
            if not CASES_JSON.exists() or CASES_JSON.read_text() != text:
                print("cases.json is out of date: run 'factory.py cases-json'", file=sys.stderr)
                return 1
            print("cases.json is up to date")
            return 0
        CASES_JSON.write_text(text)
        print(f"wrote {CASES_JSON}")
        return 0

    return 1


if __name__ == "__main__":
    sys.exit(main())
