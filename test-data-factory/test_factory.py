import json
import struct
import zipfile
import zlib
from xml.dom import minidom

import pytest

import factory
import limit_rule


def png_chunks(data: bytes):
    assert data[:8] == factory.PNG_SIGNATURE
    pos = 8
    while pos < len(data):
        (length,) = struct.unpack(">I", data[pos : pos + 4])
        kind = data[pos + 4 : pos + 8]
        body = data[pos + 8 : pos + 8 + length]
        (crc,) = struct.unpack(">I", data[pos + 8 + length : pos + 12 + length])
        yield kind, body, crc
        pos += 12 + length


@pytest.mark.parametrize("size", [factory.min_png_size(), 1_000, 65_536, 1_048_577])
def test_png_has_exact_size_and_valid_chunks(size):
    data = factory.make_png(size, "blue", seed=7)
    assert len(data) == size
    kinds = []
    for kind, body, crc in png_chunks(data):
        assert zlib.crc32(kind + body) & 0xFFFFFFFF == crc
        kinds.append(kind)
    assert kinds[0] == b"IHDR" and kinds[-1] == b"IEND"
    assert factory.PAD_CHUNK in kinds


def test_png_pixels_decode_to_the_requested_colour():
    data = factory.make_png(5_000, "green")
    idat = b"".join(body for kind, body, _ in png_chunks(data) if kind == b"IDAT")
    raw = zlib.decompress(idat)
    assert raw[1:4] == bytes(factory.COLORS["green"])


def test_png_below_minimum_size_is_rejected():
    with pytest.raises(ValueError):
        factory.make_png(factory.min_png_size() - 1)


def test_png_is_reproducible():
    assert factory.make_png(10_000, seed=3) == factory.make_png(10_000, seed=3)


def test_padding_does_not_compress():
    data = factory.make_png(200_000)
    assert len(zlib.compress(data)) > 0.99 * len(data)


def test_boundary_cases_sum_to_the_documented_totals():
    by_id = {c["id"]: c for c in factory.cases_document()["cases"]}
    limit = limit_rule.LIMITS["binary"]
    assert sum(by_id["boundary-below"]["sizes"]) == limit - 1 == 52_428_799
    assert sum(by_id["boundary-exact"]["sizes"]) == limit == 52_428_800
    assert sum(by_id["boundary-above"]["sizes"]) == limit + 1 == 52_428_801
    total = sum(by_id["unit-discriminator"]["sizes"])
    assert limit_rule.LIMITS["decimal"] < total < limit


def test_committed_cases_json_is_up_to_date():
    assert factory.CASES_JSON.read_text() == factory.cases_json_text(), (
        "run: python3 test-data-factory/factory.py cases-json"
    )


def test_docx_is_well_formed_and_keeps_image_bytes(tmp_path):
    images = [(f"IMG-{n:02d}", factory.make_png(2_000 + n, color), f"{color} square")
              for n, color in enumerate(["red", "green", "blue"], start=1)]
    path = tmp_path / "t.docx"
    factory.build_docx(path, "Title", images)

    with zipfile.ZipFile(path) as zf:
        assert zf.testzip() is None
        for name in ("[Content_Types].xml", "_rels/.rels", "word/document.xml",
                     "word/_rels/document.xml.rels"):
            minidom.parseString(zf.read(name))
        for n, (_, data, _) in enumerate(images, start=1):
            info = zf.getinfo(f"word/media/image{n}.png")
            assert info.compress_type == zipfile.ZIP_STORED
            assert zf.read(info) == data
        document = zf.read("word/document.xml").decode()
    # images appear in document order
    positions = [document.index(f'r:embed="rIdImg{n}"') for n in (1, 2, 3)]
    assert positions == sorted(positions)


def test_build_case_writes_manifest_matching_the_oracle(tmp_path):
    out = factory.build_case("boundary-above", tmp_path)
    manifest = json.loads((out / "manifest.json").read_text())
    assert manifest["total_bytes"] == 52_428_801
    assert manifest["images"][-1]["cumulative_bytes"] == 52_428_801
    assert manifest["expected"]["binary-stop-incl"] == [True] * 5 + [False]

    with zipfile.ZipFile(out / "boundary-above.docx") as zf:
        media = [i for i in zf.infolist() if i.filename.startswith("word/media/")]
        assert sum(i.file_size for i in media) == 52_428_801
        assert sum(i.compress_size for i in media) == 52_428_801


def test_damaged_images_case(tmp_path):
    out = factory.build_case("damaged-images", tmp_path)
    manifest = json.loads((out / "manifest.json").read_text())
    kinds = [i["kind"] for i in manifest["images"]]
    assert kinds == ["valid", "truncated", "empty", "valid"]
    truncated = (out / "images" / "IMG-02.png").read_bytes()
    assert truncated[:8] == factory.PNG_SIGNATURE and len(truncated) == 524_288
    assert (out / "images" / "IMG-03.png").read_bytes() == b""
    with zipfile.ZipFile(out / "damaged-images.docx") as zf:
        assert zf.getinfo("word/media/image3.png").file_size == 0
        assert "deliberately damaged (truncated)" in zf.read("word/document.xml").decode()


def test_unknown_image_kind_is_rejected():
    with pytest.raises(ValueError):
        factory.make_image(10, "weird")
    with pytest.raises(ValueError):
        factory.make_image(10, "empty")
