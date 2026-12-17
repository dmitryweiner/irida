import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  fresh,
  card,
  encrypt,
  decrypt,
  seal,
  open,
  newKeys,
  backup,
  restore,
} from '../src/crypto.ts'
test('history, rotation, sender binding and tampering', async () => {
  const a = fresh('alice'),
    b = fresh('bob')
  a.contacts.bob = [card('bob', b.keys[0])]
  b.contacts.alice = [card('alice', a.keys[0])]
  const body = 'שלום 🔒 привет'
  const payload = await encrypt(a, 'bob', 'id', body)
  const m = {
    sender: 'alice',
    recipient: 'bob',
    id: 'id',
    encrypted: 1,
    payload,
    created: 1,
    seq: 1,
    status: 0,
  }
  assert.ok(!payload.includes(body))
  assert.equal(await decrypt(a, m), body)
  assert.equal(await decrypt(b, m), body)
  const reply = {
    ...m,
    replyTo: 'original',
    payload: await encrypt(a, 'bob', 'id', body, 'original'),
  }
  assert.equal(await decrypt(b, reply), body)
  await assert.rejects(decrypt(b, { ...reply, replyTo: 'substituted' }))
  await assert.rejects(decrypt(a, { ...reply, replyTo: null }))
  await assert.rejects(decrypt(b, { ...m, replyTo: 'fabricated' }))
  await assert.rejects(decrypt(fresh('bob'), m))
  await assert.rejects(decrypt(b, { ...m, id: 'replay' }))
  const modified = JSON.parse(payload)
  modified[2] += 'x'
  await assert.rejects(decrypt(b, { ...m, payload: JSON.stringify(modified) }))
  b.keys.unshift(newKeys())
  assert.equal(await decrypt(b, m), body)
  const copy = await backup(b, 'a long passphrase')
  await assert.rejects(restore(copy, 'wrong', 'bob'))
  assert.equal(
    await decrypt(await restore(copy, 'a long passphrase', 'bob'), m),
    body,
  )
})
test('QR packet bound to transfer', async () => {
  const key = newKeys().kem
  const packet = await seal('secret', key, 'pair1')
  await assert.rejects(open(packet, key, 'pair2'))
  assert.equal(await open(packet, key, 'pair1'), 'secret')
})
