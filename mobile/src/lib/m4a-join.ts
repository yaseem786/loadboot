// Joins several .m4a recordings (AAC, one audio track each, recorded with the same settings) into ONE .m4a.
// Why: a voice note can be paused, played back, then continued (WhatsApp). Playing it back needs a finished file, so
// the recorder is stopped there and a new piece starts on "resume"; on send the pieces become one note again.
// No re-encoding: the AAC frames are copied as they are, and a fresh MP4 index (moov) is written in front of them.
// Pure functions on bytes, so they run the same on Android, iOS and in a node test.

type Box = { type: string; start: number; body: number; end: number };

function u32(b: Uint8Array, o: number) {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}
function u64(b: Uint8Array, o: number) {
  return u32(b, o) * 4294967296 + u32(b, o + 4);
}
function kids(b: Uint8Array, from: number, to: number): Box[] {
  const out: Box[] = [];
  let o = from;
  while (o + 8 <= to) {
    let size = u32(b, o);
    const type = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);
    let body = o + 8;
    if (size === 1) {
      size = u64(b, o + 8);
      body = o + 16;
    } else if (size === 0) size = to - o;
    if (size < 8 || o + size > to) break;
    out.push({ type, start: o, body, end: o + size });
    o += size;
  }
  return out;
}
function one(b: Uint8Array, parent: Box | null, type: string, from = 0, to = b.length): Box {
  const x = kids(b, parent ? parent.body : from, parent ? parent.end : to).find((k) => k.type === type);
  if (!x) throw new Error('m4a: no ' + type);
  return x;
}

type Piece = { stsd: Uint8Array; scale: number; sizes: number[]; offs: number[]; stts: [number, number][]; bytes: Uint8Array };

/** one recording → its AAC frames (offsets + sizes), their timing and the codec description */
export function readM4a(b: Uint8Array): Piece {
  const moov = one(b, null, 'moov');
  const trak = kids(b, moov.body, moov.end).filter((k) => k.type === 'trak').find((t) => {
    const hd = one(b, one(b, t, 'mdia'), 'hdlr');
    return String.fromCharCode(b[hd.body + 8], b[hd.body + 9], b[hd.body + 10], b[hd.body + 11]) === 'soun';
  });
  if (!trak) throw new Error('m4a: no audio track');
  const mdia = one(b, trak, 'mdia');
  const mdhd = one(b, mdia, 'mdhd');
  const scale = b[mdhd.body] === 1 ? u32(b, mdhd.body + 20) : u32(b, mdhd.body + 12);
  const stbl = one(b, one(b, mdia, 'minf'), 'stbl');
  const stsd = one(b, stbl, 'stsd');
  // sample sizes
  const sz = one(b, stbl, 'stsz');
  const fixed = u32(b, sz.body + 4);
  const n = u32(b, sz.body + 8);
  const sizes: number[] = [];
  for (let i = 0; i < n; i++) sizes.push(fixed || u32(b, sz.body + 12 + i * 4));
  // chunk offsets (32 or 64 bit)
  const cos = kids(b, stbl.body, stbl.end).find((k) => k.type === 'stco' || k.type === 'co64');
  if (!cos) throw new Error('m4a: no chunk offsets');
  const nc = u32(b, cos.body + 4);
  const chunks: number[] = [];
  for (let i = 0; i < nc; i++) chunks.push(cos.type === 'co64' ? u64(b, cos.body + 8 + i * 8) : u32(b, cos.body + 8 + i * 4));
  // samples per chunk, in runs
  const sc = one(b, stbl, 'stsc');
  const ns = u32(b, sc.body + 4);
  const runs: [number, number][] = [];
  for (let i = 0; i < ns; i++) runs.push([u32(b, sc.body + 8 + i * 12), u32(b, sc.body + 12 + i * 12)]);
  const offs: number[] = [];
  let s = 0;
  for (let c = 0; c < chunks.length && s < n; c++) {
    let per = 0;
    for (const [first, k] of runs) if (first <= c + 1) per = k;
    let o = chunks[c];
    for (let j = 0; j < per && s < n; j++, s++) {
      offs.push(o);
      o += sizes[s];
    }
  }
  if (offs.length !== n) throw new Error('m4a: sample table does not add up');
  for (let i = 0; i < n; i++) if (offs[i] + sizes[i] > b.length) throw new Error('m4a: sample outside the file');
  // timing
  const tt = one(b, stbl, 'stts');
  const nt = u32(b, tt.body + 4);
  const stts: [number, number][] = [];
  for (let i = 0; i < nt; i++) stts.push([u32(b, tt.body + 8 + i * 8), u32(b, tt.body + 12 + i * 8)]);
  return { stsd: b.subarray(stsd.start, stsd.end), scale, sizes, offs, stts, bytes: b };
}

// ---- writing ----
function cat(parts: Uint8Array[]) {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
function nums(...v: number[]) {
  return numArr(v);
}
function numArr(v: number[]) {
  const out = new Uint8Array(v.length * 4);
  v.forEach((x, i) => {
    out[i * 4] = (x >>> 24) & 255;
    out[i * 4 + 1] = (x >>> 16) & 255;
    out[i * 4 + 2] = (x >>> 8) & 255;
    out[i * 4 + 3] = x & 255;
  });
  return out;
}
function ascii(s: string) {
  return Uint8Array.from([...s].map((c) => c.charCodeAt(0)));
}
function box(type: string, ...body: Uint8Array[]) {
  const inner = cat(body);
  return cat([nums(inner.length + 8), ascii(type), inner]);
}
const MATRIX = nums(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

/** several .m4a recordings → one .m4a (index first, so it starts playing before it has fully downloaded) */
export function joinM4a(files: Uint8Array[]): Uint8Array {
  if (!files.length) throw new Error('m4a: nothing to join');
  const ps = files.map(readM4a);
  const a = ps[0];
  for (const p of ps) {
    if (p.scale !== a.scale) throw new Error('m4a: pieces have different time scales');
    // codec, channels and sample rate must match (the esds bit-rate fields may differ per piece; the first piece's is kept)
    const key = (d: Uint8Array) => [20, 21, 22, 23, 40, 41, 48, 49, 50, 51].map((i) => d[i]).join(',');
    if (p.stsd.length < 52 || key(p.stsd) !== key(a.stsd)) throw new Error('m4a: pieces have different formats');
  }
  const sizes: number[] = [];
  const stts: [number, number][] = [];
  const data: Uint8Array[] = [];
  let dur = 0;
  for (const p of ps) {
    for (let i = 0; i < p.sizes.length; i++) {
      sizes.push(p.sizes[i]);
      data.push(p.bytes.subarray(p.offs[i], p.offs[i] + p.sizes[i]));
    }
    for (const [k, d] of p.stts) {
      dur += k * d;
      const last = stts[stts.length - 1];
      if (last && last[1] === d) last[0] += k;
      else stts.push([k, d]);
    }
  }
  if (!sizes.length) throw new Error('m4a: no audio');
  if (dur > 0xffffffff) throw new Error('m4a: too long');
  const ftyp = box('ftyp', ascii('M4A '), nums(0), ascii('M4A mp42isom'));
  const moov = (at: number) =>
    box(
      'moov',
      box('mvhd', nums(0, 0, 0, a.scale, dur, 0x10000), Uint8Array.from([1, 0, 0, 0]), nums(0, 0), MATRIX, nums(0, 0, 0, 0, 0, 0, 2)),
      box(
        'trak',
        box('tkhd', nums(7, 0, 0, 1, 0, dur, 0, 0), Uint8Array.from([0, 0, 0, 0, 1, 0, 0, 0]), MATRIX, nums(0, 0)),
        box(
          'mdia',
          box('mdhd', nums(0, 0, 0, a.scale, dur), Uint8Array.from([0x55, 0xc4, 0, 0])),
          box('hdlr', nums(0, 0), ascii('soun'), nums(0, 0, 0), ascii('SoundHandler\0')),
          box(
            'minf',
            box('smhd', nums(0, 0)),
            box('dinf', box('dref', nums(0, 1), box('url ', nums(1)))),
            box(
              'stbl',
              a.stsd,
              box('stts', nums(0, stts.length), numArr(stts.flat())),
              box('stsc', nums(0, 1, 1, sizes.length, 1)),
              box('stsz', nums(0, 0, sizes.length), numArr(sizes)),
              box('stco', nums(0, 1, at)),
            ),
          ),
        ),
      ),
    );
  const len = moov(0).length;
  const mdat = cat(data);
  const at = ftyp.length + len + 8;
  return cat([ftyp, moov(at), nums(mdat.length + 8), ascii('mdat'), mdat]);
}
