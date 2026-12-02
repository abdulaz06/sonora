// Minisign signature verification (what Tauri's updater signatures are): the
// release workflow checks every updater artifact against the app's public key
// before anything is published. Node's crypto only, no dependencies.
//
// Formats (https://jedisct1.github.io/minisign/):
//   public key: "untrusted comment: …\n" + base64("Ed" | key id (8) | Ed25519 key (32))
//   signature:  "untrusted comment: …\n" + base64(alg (2) | key id (8) | sig (64)) + "\n"
//               "trusted comment: …\n" + base64(global sig (64) over sig | trusted comment)
//   alg "ED": the signed message is BLAKE2b-512(file) (prehashed, what Tauri uses); "Ed": the file itself.
// Tauri stores both, base64-encoded once more, in tauri.conf.json (pubkey) and in .sig files / latest.json.
import { createHash, createPublicKey, verify } from 'node:crypto';

const SPKI_ED25519 = Buffer.from('302a300506032b6570032100', 'hex');

/** Tauri's base64 wrapping → the minisign text inside (accepts the text itself too). */
export function unwrap(b64OrText) {
  const s = String(b64OrText).trim();
  if (s.startsWith('untrusted comment:')) return s;
  return Buffer.from(s, 'base64').toString('utf8');
}

function lines(text) {
  return text.replace(/\r\n/g, '\n').split('\n').filter((l) => l.length > 0);
}

/** → { keyId: hex, key: KeyObject } */
export function parsePublicKey(b64OrText) {
  const ls = lines(unwrap(b64OrText));
  const raw = Buffer.from(ls.find((l) => !l.startsWith('untrusted comment:')) ?? '', 'base64');
  if (raw.length !== 42 || raw.subarray(0, 2).toString('latin1') !== 'Ed') throw new Error('not a minisign Ed25519 public key');
  return {
    keyId: raw.subarray(2, 10).toString('hex'),
    key: createPublicKey({ key: Buffer.concat([SPKI_ED25519, raw.subarray(10)]), format: 'der', type: 'spki' }),
  };
}

/** → { alg, keyId, sig, trusted, globalSig } */
export function parseSignature(b64OrText) {
  const ls = lines(unwrap(b64OrText));
  if (ls.length < 4 || !ls[0].startsWith('untrusted comment:') || !ls[2].startsWith('trusted comment: ')) throw new Error('malformed minisign signature');
  const raw = Buffer.from(ls[1], 'base64');
  if (raw.length !== 74) throw new Error('malformed minisign signature line');
  return {
    alg: raw.subarray(0, 2).toString('latin1'),
    keyId: raw.subarray(2, 10).toString('hex'),
    sig: raw.subarray(10),
    trusted: ls[2].slice('trusted comment: '.length),
    globalSig: Buffer.from(ls[3], 'base64'),
  };
}

/**
 * Verify `data` (a Buffer) against a signature and public key (Tauri base64 or minisign text).
 * → { ok: true, trusted } or { ok: false, reason }
 */
export function verifyMinisign(data, signature, publicKey) {
  let pk, s;
  try {
    pk = parsePublicKey(publicKey);
    s = parseSignature(signature);
  } catch (e) {
    return { ok: false, reason: e.message };
  }
  if (s.keyId !== pk.keyId) return { ok: false, reason: `signed with key ${s.keyId}, expected ${pk.keyId}` };
  let message;
  if (s.alg === 'ED') message = createHash('blake2b512').update(data).digest();
  else if (s.alg === 'Ed') message = data;
  else return { ok: false, reason: `unknown algorithm ${s.alg}` };
  if (!verify(null, message, pk.key, s.sig)) return { ok: false, reason: 'signature does not match the file' };
  if (!verify(null, Buffer.concat([s.sig, Buffer.from(s.trusted, 'utf8')]), pk.key, s.globalSig)) return { ok: false, reason: 'trusted comment signature does not match' };
  return { ok: true, trusted: s.trusted };
}
