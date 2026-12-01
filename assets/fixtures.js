// Browser port of test-data-factory/factory.py: valid PNGs of an exact byte
// size and minimal DOCX/ZIP files that store them uncompressed. No
// dependencies. Sizes match the Python factory exactly; the bytes differ
// (different padding generator), so SHA-256 values do too.

const COLORS = {
  red: [220, 38, 38], green: [22, 163, 74], blue: [37, 99, 235], orange: [234, 88, 12],
  purple: [124, 58, 237], teal: [13, 148, 136], magenta: [219, 39, 119], olive: [101, 113, 28],
};
export const COLOR_NAMES = Object.keys(COLORS);
const SIDE = 32;
const enc = new TextEncoder();

// ------------------------------------------------------------------ CRC/adler

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(...chunks) {
  let c = 0xffffffff;
  for (const bytes of chunks) {
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes) {
  let a = 1; let b = 0;
  for (let i = 0; i < bytes.length; i++) { a = (a + bytes[i]) % 65521; b = (b + a) % 65521; }
  return ((b << 16) | a) >>> 0;
}

const u32be = (n) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);

function concat(parts) {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// ------------------------------------------------------------------------ PNG

function chunk(type, data) {
  const t = enc.encode(type);
  return concat([u32be(data.length), t, data, u32be(crc32(t, data))]);
}

/** zlib stream with one stored (uncompressed) deflate block. */
function zlibStored(raw) {
  const len = raw.length; // < 65536 for a 32×32 RGB image
  return concat([
    new Uint8Array([0x78, 0x01, 0x01, len & 255, len >>> 8, ~len & 255, (~len >>> 8) & 255]),
    raw,
    u32be(adler32(raw)),
  ]);
}

function baseParts(color) {
  const [r, g, b] = COLORS[color];
  const ihdr = new Uint8Array(13);
  ihdr.set(u32be(SIDE), 0); ihdr.set(u32be(SIDE), 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const row = new Uint8Array(1 + SIDE * 3);
  for (let x = 0; x < SIDE; x++) row.set([r, g, b], 1 + x * 3);
  const raw = new Uint8Array(row.length * SIDE);
  for (let y = 0; y < SIDE; y++) raw.set(row, y * row.length);
  return {
    head: concat([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr)]),
    idat: chunk('IDAT', zlibStored(raw)),
    iend: chunk('IEND', new Uint8Array(0)),
  };
}

export function minPngSize(color = 'red') {
  const { head, idat, iend } = baseParts(color);
  return head.length + idat.length + iend.length + 12;
}

function paddingBytes(n, seed) {
  const out = new Uint8Array(n);
  let a = (seed * 2654435761) >>> 0;
  for (let i = 0; i < n; i += 4) {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    t = (t ^ (t >>> 14)) >>> 0;
    out[i] = t & 255; if (i + 1 < n) out[i + 1] = (t >>> 8) & 255;
    if (i + 2 < n) out[i + 2] = (t >>> 16) & 255; if (i + 3 < n) out[i + 3] = t >>> 24;
  }
  return out;
}

/** A valid PNG of exactly `size` bytes (solid colour, padded with a qaPd chunk). */
export function makePng(size, color = 'red', seed = 1) {
  const { head, idat, iend } = baseParts(color);
  const pad = size - (head.length + idat.length + iend.length + 12);
  if (pad < 0) throw new Error(`${size.toLocaleString('en-US')} bytes is below the minimum PNG size (${minPngSize(color)} bytes).`);
  const out = concat([head, chunk('qaPd', paddingBytes(pad, seed)), idat, iend]);
  if (out.length !== size) throw new Error('internal size mismatch');
  return out;
}

export function makeImage(size, kind = 'valid', color = 'red', seed = 1) {
  if (kind === 'valid') return makePng(size, color, seed);
  if (kind === 'truncated') return makePng(size * 2, color, seed).slice(0, size);
  if (kind === 'empty') return new Uint8Array(0);
  throw new Error(`unknown image kind ${kind}`);
}

// ------------------------------------------------------------------------ ZIP

const u16le = (n) => [n & 255, (n >>> 8) & 255];
const u32le = (n) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];

/** Minimal ZIP writer, every entry stored (no compression). files: [name, Uint8Array][] */
export function zipStored(files) {
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [name, data] of files) {
    const nameBytes = enc.encode(name);
    const crc = crc32(data);
    const common = [...u16le(20), ...u16le(0), ...u16le(0), ...u16le(0), ...u16le(0x21), ...u32le(crc), ...u32le(data.length), ...u32le(data.length), ...u16le(nameBytes.length), ...u16le(0)];
    const local = new Uint8Array([0x50, 0x4b, 0x03, 0x04, ...common]);
    parts.push(local, nameBytes, data);
    central.push(new Uint8Array([0x50, 0x4b, 0x01, 0x02, ...u16le(20), ...common, ...u16le(0), ...u16le(0), ...u16le(0), ...u32le(0), ...u32le(offset)]), nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const centralSize = central.reduce((s, p) => s + p.length, 0);
  const end = new Uint8Array([0x50, 0x4b, 0x05, 0x06, ...u16le(0), ...u16le(0), ...u16le(files.length), ...u16le(files.length), ...u32le(centralSize), ...u32le(offset), ...u16le(0)]);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}

// ----------------------------------------------------------------------- DOCX

const xmlEscape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const EMU = 1371600;
const para = (t) => `<w:p><w:r><w:t xml:space="preserve">${xmlEscape(t)}</w:t></w:r></w:p>`;
const imagePara = (n) => `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${EMU}" cy="${EMU}"/><wp:docPr id="${n}" name="IMG-${String(n).padStart(2, '0')}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="image${n}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${EMU}" cy="${EMU}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;

/** Build the images of a case: [{label, color, kind, bytes, data}] */
export function caseImages(sizes, kinds = []) {
  return sizes.map((size, i) => {
    const color = COLOR_NAMES[i % COLOR_NAMES.length];
    const kind = kinds[i] ?? 'valid';
    return { label: `IMG-${String(i + 1).padStart(2, '0')}`, color, kind, bytes: size, data: makeImage(size, kind, color, i + 1) };
  });
}

export function buildDocx(title, images) {
  const body = [para(title)];
  const rels = [];
  images.forEach((img, i) => {
    const n = i + 1;
    const sentence = img.kind === 'valid'
      ? `${img.label} is a solid ${img.color} square of exactly ${img.bytes.toLocaleString('en-US')} bytes.`
      : `${img.label} is a deliberately damaged (${img.kind}) image file of ${img.bytes.toLocaleString('en-US')} bytes.`;
    body.push(para(`Section ${n}. ${sentence}`), imagePara(n));
    rels.push(`<Relationship Id="rIdImg${n}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image${n}.png"/>`);
  });
  body.push(para('End of document.'));
  const files = [
    ['[Content_Types].xml', enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')],
    ['_rels/.rels', enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')],
    ['word/document.xml', enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W_NS}><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`)],
    ['word/_rels/document.xml.rels', enc.encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`)],
    ...images.map((img, i) => [`word/media/image${i + 1}.png`, img.data]),
  ];
  return new Blob([zipStored(files)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

export function manifest(caseId, title, images) {
  let running = 0;
  return {
    case: caseId,
    title,
    generated_by: 'companion page (assets/fixtures.js)',
    total_bytes: images.reduce((s, i) => s + i.bytes, 0),
    images: images.map((i) => ({ label: i.label, color: i.color, kind: i.kind, bytes: i.bytes, cumulative_bytes: (running += i.bytes) })),
  };
}
