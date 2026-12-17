import { ml_kem768_x25519 as kem } from '@noble/post-quantum/hybrid.js'
import { ml_dsa44 as dsa } from '@noble/post-quantum/ml-dsa.js'
import { sha256 } from '@noble/hashes/sha2.js'
import { hkdf } from '@noble/hashes/hkdf.js'
import type { Message } from './types.ts'

const utf = (s: string) => new TextEncoder().encode(s)
const text = (b: ArrayBuffer) =>
  new TextDecoder('utf8', { fatal: true }).decode(b)
const encode = (b: Uint8Array) => {
  let s = ''
  for (let i = 0; i < b.length; i += 8192)
    s += String.fromCharCode(...b.subarray(i, i + 8192))
  return btoa(s)
}
const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n))
const digest = (b: Uint8Array) => encode(sha256(b))
export const secret = () => encode(random(32))
export const newKeys = () => ({ kem: secret(), sig: secret() })
export type Keys = ReturnType<typeof newKeys>
export type Vault = {
  uid: string
  keys: Keys[]
  contacts: Record<string, string[]>
}
export const fresh = (uid: string): Vault => ({
  uid,
  keys: [newKeys()],
  contacts: {},
})
export function card(uid: string, k: Keys) {
  const pk = kem.keygen(decode(k.kem)).publicKey
  const verifier = dsa.keygen(decode(k.sig)).publicKey
  return ['irida1', uid, encode(pk), digest(verifier)].join('.')
}
export const fingerprint = (c: string) => digest(utf(c))
export function parseCard(uid: string, c: string) {
  const [tag, id, key, hash, ...rest] = c.split('.')
  if (
    tag !== 'irida1' ||
    id !== uid ||
    rest.length ||
    decode(key).length !== 1216 ||
    decode(hash).length !== 32
  )
    throw Error('card')
  return { key: decode(key), hash }
}
export function validate(v: Vault, uid: string) {
  if (v.uid !== uid || !v.keys.length) throw Error('account')
  for (const k of v.keys) card(uid, k)
  for (const [id, list] of Object.entries(v.contacts))
    for (const c of list) parseCard(id, c)
  return v
}
async function aes(key: Uint8Array) {
  return crypto.subtle.importKey('raw', new Uint8Array(key), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ])
}
export async function seal(data: string, key: string, context: string) {
  const iv = random(12)
  const result = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: utf(context) },
    await aes(decode(key)),
    utf(data),
  )
  return encode(iv) + '.' + encode(new Uint8Array(result))
}
export async function open(packet: string, key: string, context: string) {
  const [iv, data, ...rest] = packet.split('.')
  if (rest.length) throw Error('packet')
  return text(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: decode(iv), additionalData: utf(context) },
      await aes(decode(key)),
      decode(data),
    ),
  )
}
async function passwordKey(password: string, salt: string) {
  const material = await crypto.subtle.importKey(
    'raw',
    utf(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  return encode(
    new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: decode(salt),
          hash: 'SHA-256',
          iterations: 600000,
        },
        material,
        256,
      ),
    ),
  )
}
export async function backup(v: Vault, password: string) {
  const salt = encode(random(16))
  return JSON.stringify({
    version: 1,
    salt,
    packet: await seal(
      JSON.stringify(v),
      await passwordKey(password, salt),
      'irida-backup-v1',
    ),
  })
}
export async function restore(raw: string, password: string, uid: string) {
  const { version, salt, packet } = JSON.parse(raw)
  if (version !== 1) throw Error('version')
  return validate(
    JSON.parse(
      await open(packet, await passwordKey(password, salt), 'irida-backup-v1'),
    ),
    uid,
  )
}

// A single content key wrapped independently for each participant, including
// the sender so that another linked device can open sent history.
function wrappingKey(shared: Uint8Array, context: string) {
  return encode(hkdf(sha256, shared, undefined, utf(context), 32))
}
export async function encrypt(
  v: Vault,
  to: string,
  id: string,
  body: string,
  replyTo?: string,
) {
  const k = v.keys[0],
    sender = card(v.uid, k),
    recipient = v.contacts[to][0]
  const header = [
    'irida-message-v1',
    id,
    v.uid,
    to,
    fingerprint(sender),
    fingerprint(recipient),
  ]
  // Bind the reply reference to the signature and AEAD. Preserve the original header for ordinary messages.
  if (replyTo) header.push(replyTo)
  const aad = JSON.stringify(header)
  const content = secret()
  const wraps = await Promise.all(
    [sender, recipient].map(async (c, i) => {
      const { cipherText, sharedSecret } = kem.encapsulate(
        parseCard(i ? to : v.uid, c).key,
      )
      const context = aad + ':wrap:' + i
      return [
        encode(cipherText),
        await seal(content, wrappingKey(sharedSecret, context), context),
      ]
    }),
  )
  const payload = await seal(body, content, aad)
  const signer = dsa.keygen(decode(k.sig))
  const signature = dsa.sign(
    utf(JSON.stringify([header, wraps, payload])),
    signer.secretKey,
  )
  return JSON.stringify([
    header,
    wraps,
    payload,
    encode(signer.publicKey),
    encode(signature),
  ])
}
export async function decrypt(v: Vault, m: Message) {
  const [h, wraps, payload, signer, signature] = JSON.parse(m.payload)
  const i = m.sender === v.uid ? 0 : 1
  if (
    !m.encrypted ||
    h.length !== (m.replyTo ? 7 : 6) ||
    h[6] !== (m.replyTo ?? undefined) ||
    h[0] !== 'irida-message-v1' ||
    h[1] !== m.id ||
    h[2] !== m.sender ||
    h[3] !== m.recipient ||
    h[2 + i] !== v.uid
  )
    throw Error('routing')
  const k = v.keys.find((k) => fingerprint(card(v.uid, k)) === h[4 + i])
  if (!k) throw Error('key')
  const sender = i
    ? v.contacts[m.sender]?.find((c) => fingerprint(c) === h[4])
    : card(v.uid, k)
  if (
    !sender ||
    parseCard(m.sender, sender).hash !== digest(decode(signer)) ||
    !dsa.verify(
      decode(signature),
      utf(JSON.stringify([h, wraps, payload])),
      decode(signer),
    )
  )
    throw Error('signature')
  const [ct, wrapped] = wraps[i]
  const shared = kem.decapsulate(
    decode(ct),
    kem.keygen(decode(k.kem)).secretKey,
  )
  const aad = JSON.stringify(h),
    context = aad + ':wrap:' + i
  return open(
    payload,
    await open(wrapped, wrappingKey(shared, context), context),
    aad,
  )
}
