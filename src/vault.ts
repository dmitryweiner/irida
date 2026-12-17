import { del, get, set } from 'idb-keyval'
import { api } from './api'
import { fresh, card, fingerprint, validate, type Vault } from './crypto'
import type { Profile } from './types'
export const current = (v: Vault) => fingerprint(card(v.uid, v.keys[0]))
const name = (uid: string) => 'irida:v1:' + uid
export const load = (uid: string) => get<Vault>(name(uid))
export async function initialize(p: Profile) {
  const pendingKey = name(p.id) + ':pending'
  if (p.fingerprint) {
    const [v, pending] = await Promise.all([load(p.id), get<Vault>(pendingKey)])
    if (!pending || current(pending) !== p.fingerprint) return v
  }
  return navigator.locks.request(name(p.id), async () => {
    let v = await load(p.id)
    if (p.fingerprint) {
      const pending = await get<Vault>(pendingKey)
      if (pending && current(pending) === p.fingerprint) {
        await set(name(p.id), pending)
        await del(pendingKey)
        return pending
      }
    } else {
      if (!v) {
        v = fresh(p.id)
        await set(name(p.id), v)
      }
      await api('profile', { fingerprint: current(v), old: null })
      p.fingerprint = current(v)
    }
    return v
  })
}
export async function save(p: Profile, v: Vault, rotate = false) {
  return navigator.locks.request(name(p.id), async () => {
    validate(v, p.id)
    if (!rotate && current(v) !== p.fingerprint) throw Error('wrong identity')
    const prev = await load(p.id)
    if (prev) {
      for (const k of prev.keys)
        if (!v.keys.some((a) => a.kem === k.kem)) v.keys.push(k)
      for (const [id, keys] of Object.entries(prev.contacts))
        v.contacts[id] = [...new Set([...(v.contacts[id] || []), ...keys])]
    }
    if (rotate) {
      // Keep recoverable material locally even if the commit is interrupted.
      await set(name(p.id) + ':pending', v)
      await api('profile', { old: p.fingerprint, fingerprint: current(v) })
    }
    await set(name(p.id), v)
    if (rotate) await del(name(p.id) + ':pending')
  })
}
