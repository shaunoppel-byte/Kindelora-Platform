// Synthetic-only Web Crypto envelope prototype. No persistence, recovery, account auth or production integration.
const subtle = () => globalThis.crypto.subtle;
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const validId = x => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(x);
function binding(accountId, entryId, revision) {
  if (!validId(accountId) || !validId(entryId) || !Number.isSafeInteger(revision) || revision < 1) throw Error('Invalid binding');
  return encoder.encode(JSON.stringify(['reflect-entry', 1, accountId, entryId, revision]));
}
function validKey(key) {
  if (!key || key.type !== 'secret' || key.extractable !== false || key.algorithm?.name !== 'AES-GCM' || key.algorithm?.length !== 256) throw Error('Invalid vault key');
}
export async function createVaultKey() {
  return subtle().generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function sealApprovedEntry(key, accountId, entryId, state) {
  validKey(key);
  if (!state || state.phase !== 'approved' || state.approval !== state.revision || !['read','listen'].includes(state.review) || typeof state.text !== 'string' || !state.text.trim() || state.text.length > 20000) throw Error('Exact reviewed approval required');
  const revision = state.revision;
  const text = state.text;
  const aad = binding(accountId, entryId, revision);
  const bytes = encoder.encode(text);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  try {
    if (decoder.decode(bytes) !== text) throw Error('Invalid Unicode text');
    const ciphertext = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: aad, tagLength: 128 }, key, bytes));
    return { version: 1, revision, iv: Array.from(iv), ciphertext: Array.from(ciphertext) };
  } finally { bytes.fill(0); }
}
export async function openEntry(key, accountId, entryId, expectedRevision, envelope) {
  validKey(key);
  const aad = binding(accountId, entryId, expectedRevision);
  const byteArray = (x, min, max) => Array.isArray(x) && x.length >= min && x.length <= max && Array.from(x).every(b => Number.isInteger(b) && b >= 0 && b <= 255);
  if (!envelope || envelope.version !== 1 || envelope.revision !== expectedRevision || !byteArray(envelope.iv,12,12) || !byteArray(envelope.ciphertext,17,60016)) throw Error('Invalid envelope');
  try {
    const bytes = new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: Uint8Array.from(envelope.iv), additionalData: aad, tagLength: 128 }, key, Uint8Array.from(envelope.ciphertext)));
    try { return decoder.decode(bytes); } finally { bytes.fill(0); }
  } catch { throw Error('Unable to unlock entry'); }
}
