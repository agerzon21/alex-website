/**
 * "Send us a login" (server/secretbox.ts): a client sends a login that can't come as an invite (a test account for the App Store reviewers, an old host),
 * sealed in their own browser so that only Alex can open it. Shared by the client's page, which seals, and the admin, which makes the key and opens.
 * WebCrypto only, and only in a browser: the server never runs the functions below, and never sees a passphrase, a private key or a login.
 *
 * The key: Alex's browser makes an ECDH P-256 pair. The private half is sealed with AES-GCM under a key that PBKDF2-SHA-256 (ROUNDS) draws from a passphrase
 * only Alex knows, and only that sealed copy goes to the server, so any device of Alex's opens it with the passphrase. The passphrase itself goes nowhere.
 * A login: the client's browser makes a pair of its own for this one login, agrees a secret with Alex's public key (ECDH), draws an AES-GCM key from it (HKDF-SHA-256)
 * and seals the words, padded to a multiple of PAD so the length says little. What it is for, the project and the key's number are sealed in as additional data:
 * changed on the server afterwards, the login no longer opens.
 */
export const ROUNDS = 1_000_000;
/** What a box may ask for at most: more would only keep a phone busy. */
export const MOST_ROUNDS = 5_000_000;
/** Characters, as the boxes on the page count them. */
export const LIMITS = { label: 80, user: 200, secret: 2000, note: 1000 } as const;
/** Bytes of the sealed words: padded to a multiple of PAD, at most SEALED. AES-GCM adds 16. */
export const PAD = 256, SEALED = 6144;
/** Unread, a login deletes itself after this many days. */
export const KEPT_DAYS = 7;
/** Lines of the access list where a login may be the only way: the store reviewers' test login, another host, other services. */
export const byLogin = (service: string) => service === 'login' || service === 'host' || service === 'other';

/** Alex's public key, as the client's page gets it. */
export interface Box { id: number; public_key: string }
/** The key pair as the server keeps it: the public half, and the private half sealed with the passphrase. */
export interface Locked { public_key: string; wrapped: string; salt: string; iv: string; rounds: number }
/** One login, sealed: the client's one-time public key, the nonce and the sealed words, all base64. */
export interface Sealed { e: string; iv: string; ct: string }
export interface Login { user: string; secret: string; note: string }
export type SentState = 'waiting' | 'opened' | 'expired' | 'renewed';
export interface Sent { id: number; project_id: number; label: string; state: SentState; created_at: string; opened_at: string | null }
export interface ClientBox { box: Box | null; sent: Sent[] }

type Bytes = Uint8Array<ArrayBuffer>;
const te = new TextEncoder(), td = new TextDecoder();
const subtle = () => globalThis.crypto.subtle;
const rand = (n: number): Bytes => globalThis.crypto.getRandomValues(new Uint8Array(n));
const EC = { name: 'ECDH', namedCurve: 'P-256' } as const;
export const b64 = (b: ArrayBuffer | Uint8Array) => { const u = b instanceof Uint8Array ? b : new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); };
export const unb64 = (s: string): Bytes => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** One way to write what it is for, the same in the browser and on the server, because it is sealed in: no invisible characters, single spaces. */
export const labelOf = (s: string) => s.normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replace(/\s+/g, ' ').trim();
const aad = (key: number, project: number, label: string): Bytes => te.encode(`gerz.dev login box v1\nkey ${key}\nproject ${project}\nfor ${labelOf(label)}`);
const aadKey = (publicKey: string): Bytes => te.encode(`gerz.dev login box key v1\n${publicKey}`);

/** Why a passphrase is too easy, or null. It is only ever checked here, in Alex's browser. */
export function weak(p: string): string | null {
  if (p.length < 12) return 'Use at least 12 characters. Four or five words you can remember work well.';
  if (new Set(p.toLowerCase()).size < 6) return 'Use more different letters.';
  if (/^(pass(word|phrase)|gerz\.?dev|qwerty|letmein|iloveyou|123456|abcdef|aaaaaa)/i.test(p.replace(/[^a-z0-9.]/gi, ''))) return 'Choose something nobody would guess.';
  return null;
}

async function fromPassphrase(p: string, salt: Bytes, rounds: number) {
  if (!Number.isInteger(rounds) || rounds < 100_000 || rounds > MOST_ROUNDS) throw new Error('rounds');
  const base = await subtle().importKey('raw', te.encode(p.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function lock(pkcs8: Bytes, public_key: string, passphrase: string): Promise<Locked> {
  const salt = rand(16), iv = rand(12), k = await fromPassphrase(passphrase, salt, ROUNDS);
  const wrapped = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: aadKey(public_key) }, k, pkcs8);
  return { public_key, wrapped: b64(wrapped), salt: b64(salt), iv: b64(iv), rounds: ROUNDS };
}
/** The private half as bytes, or null when the passphrase doesn't open it. Wiped by whoever asked, right after use. */
async function unlock(l: Locked, passphrase: string): Promise<Bytes | null> {
  try {
    const k = await fromPassphrase(passphrase, unb64(l.salt), l.rounds);
    return new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: unb64(l.iv), additionalData: aadKey(l.public_key) }, k, unb64(l.wrapped)));
  } catch { return null; }
}

/** A new key pair for the login box, its private half sealed with the passphrase. Opened once at once, so a fault shows now and not when the first login comes. */
export async function makeBox(passphrase: string): Promise<Locked> {
  const pair = (await subtle().generateKey(EC, true, ['deriveBits'])) as CryptoKeyPair;
  const pkcs8 = new Uint8Array(await subtle().exportKey('pkcs8', pair.privateKey));
  try {
    const locked = await lock(pkcs8, b64(await subtle().exportKey('spki', pair.publicKey)), passphrase);
    await tried(locked, passphrase);
    return locked;
  } finally { pkcs8.fill(0); }
}
/** The same key pair under a new passphrase. Null when the old one is wrong. */
export async function relock(l: Locked, old: string, next: string): Promise<Locked | null> {
  const pkcs8 = await unlock(l, old);
  if (!pkcs8) return null;
  try { const locked = await lock(pkcs8, l.public_key, next); await tried(locked, next); return locked; } finally { pkcs8.fill(0); }
}
/** The private key, opened with the passphrase, or null when it is wrong. It can't be taken out of the browser's crypto again. */
export async function openBox(l: Locked, passphrase: string): Promise<CryptoKey | null> {
  const pkcs8 = await unlock(l, passphrase);
  if (!pkcs8) return null;
  try { return await subtle().importKey('pkcs8', pkcs8, EC, false, ['deriveBits']); } catch { return null; } finally { pkcs8.fill(0); }
}
/** Seals a made-up login for this key and opens it again. */
async function tried(l: Locked, passphrase: string) {
  const key = await openBox(l, passphrase), test = { user: 'test', secret: 'test', note: '' };
  const back = key && (await unseal(key, 0, 0, 'test', await seal({ id: 0, public_key: l.public_key }, 0, 'test', test)));
  if (!back || back.secret !== 'test') throw new Error("This browser couldn't make the key. Try another browser.");
}

async function aesFor(mine: CryptoKey, theirs: CryptoKey, salt: Bytes, use: 'encrypt' | 'decrypt') {
  const bits = await subtle().deriveBits({ name: 'ECDH', public: theirs }, mine, 256);
  const hk = await subtle().importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: te.encode('gerz.dev login box v1') }, hk, { name: 'AES-GCM', length: 256 }, false, [use]);
}
/** The words as they are sealed: JSON, padded with spaces. Null when it is too long. */
export function packed(l: Login): Bytes | null {
  const raw = te.encode(JSON.stringify({ u: l.user, s: l.secret, n: l.note })), size = Math.ceil((raw.length + 1) / PAD) * PAD;
  if (size > SEALED) return null;
  const out = new Uint8Array(size).fill(0x20); out.set(raw); return out;
}
/** Seals one login for Alex's public key, in the client's browser. */
export async function seal(box: Box, project: number, label: string, login: Login): Promise<Sealed> {
  const words = packed(login);
  if (!words) throw new Error('That is too long to send in one go. Send it in two parts.');
  const alex = await subtle().importKey('spki', unb64(box.public_key), EC, false, []);
  const mine = (await subtle().generateKey(EC, false, ['deriveBits'])) as CryptoKeyPair, e = new Uint8Array(await subtle().exportKey('raw', mine.publicKey));
  const k = await aesFor(mine.privateKey, alex, e, 'encrypt'), iv = rand(12);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: aad(box.id, project, label) }, k, words);
  words.fill(0);
  return { e: b64(e), iv: b64(iv), ct: b64(ct) };
}
/** Opens one login with the private key, in Alex's browser. Null when it doesn't open: another key, or something was changed after it was sent. */
export async function unseal(key: CryptoKey, keyId: number, project: number, label: string, s: Sealed): Promise<Login | null> {
  try {
    const e = unb64(s.e), them = await subtle().importKey('raw', e, EC, false, []), k = await aesFor(key, them, e, 'decrypt');
    const j = JSON.parse(td.decode(await subtle().decrypt({ name: 'AES-GCM', iv: unb64(s.iv), additionalData: aad(keyId, project, label) }, k, unb64(s.ct))));
    return { user: String(j?.u ?? ''), secret: String(j?.s ?? ''), note: String(j?.n ?? '') };
  } catch { return null; }
}
