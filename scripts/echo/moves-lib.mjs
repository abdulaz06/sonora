// Echo's move file for the tools (same format as src/styles/echo/motion.ts parseMoves; convert-cmu.py writes it).
//   'ECHO' u32 version, u32 clipCount, u32 jointCount, u32 boneCount, bones (u8 parent, u8 child),
//   then per clip: u8 nameLen, name, f32 fps, u32 frames, f32 period, f32 first, frames × joints × 3 × i16 (mm).

export function parseMoves(buf) {
  const v = new DataView(buf);
  let o = 4;
  const u32 = () => { const x = v.getUint32(o, true); o += 4; return x; };
  const f32 = () => { const x = v.getFloat32(o, true); o += 4; return x; };
  const version = u32();
  const nClips = u32(), nJ = u32(), nB = u32();
  const bones = [];
  for (let i = 0; i < nB; i++) { bones.push([v.getUint8(o), v.getUint8(o + 1)]); o += 2; }
  const clips = [];
  for (let c = 0; c < nClips; c++) {
    const len = v.getUint8(o); o += 1;
    const name = new TextDecoder().decode(new Uint8Array(buf, o, len)); o += len;
    const fps = f32(), frames = u32(), period = f32(), first = f32();
    const data = new Int16Array(buf.slice(o, o + frames * nJ * 3 * 2)); o += frames * nJ * 3 * 2;
    clips.push({ name, fps, frames, period, first, data });
  }
  return { version, joints: nJ, bones, clips };
}

/** Write a move file (the same format). */
export function writeMoves(moves) {
  const enc = new TextEncoder();
  const parts = [];
  const head = new DataView(new ArrayBuffer(20 + moves.bones.length * 2));
  [0x4f484345 /* 'ECHO' little-endian */, moves.version ?? 1, moves.clips.length, moves.joints, moves.bones.length].forEach((x, i) => head.setUint32(i * 4, x, true));
  moves.bones.forEach(([a, b], i) => { head.setUint8(20 + i * 2, a); head.setUint8(21 + i * 2, b); });
  parts.push(new Uint8Array(head.buffer));
  for (const c of moves.clips) {
    const name = enc.encode(c.name);
    const meta = new DataView(new ArrayBuffer(1 + name.length + 16));
    meta.setUint8(0, name.length);
    new Uint8Array(meta.buffer).set(name, 1);
    let o = 1 + name.length;
    meta.setFloat32(o, c.fps, true); meta.setUint32(o + 4, c.frames, true); meta.setFloat32(o + 8, c.period, true); meta.setFloat32(o + 12, c.first, true);
    parts.push(new Uint8Array(meta.buffer));
    parts.push(new Uint8Array(c.data.buffer, c.data.byteOffset, c.frames * moves.joints * 3 * 2));
  }
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** Version 2 (1.3, scripts/echo/build-moves-13.mjs): the clips, then u32 length + JSON { meta, graph }. Returns the
 * clip bytes and the parsed trailer (null for a version-1 file). */
export function splitTrailer(buf) {
  const v = new DataView(buf);
  let o = 8;
  const nClips = v.getUint32(o, true), nJ = v.getUint32(o + 4, true), nB = v.getUint32(o + 8, true);
  o = 20 + nB * 2;
  for (let c = 0; c < nClips; c++) {
    const len = v.getUint8(o); o += 1 + len;
    const frames = v.getUint32(o + 4, true); o += 16 + frames * nJ * 3 * 2;
  }
  const body = new Uint8Array(buf, 0, o);
  if (o + 4 > buf.byteLength) return { body, trailer: null };
  const n = v.getUint32(o, true);
  return { body, trailer: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, o + 4, n))) };
}

/** The same clips with a new trailer. */
export function withTrailer(body, trailer) {
  const json = new TextEncoder().encode(JSON.stringify(trailer));
  const out = new Uint8Array(body.length + 4 + json.length);
  out.set(body, 0);
  new DataView(out.buffer).setUint32(body.length, json.length, true);
  out.set(json, body.length + 4);
  return out;
}
