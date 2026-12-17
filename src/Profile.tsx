import { useState, useEffect, useRef } from 'react'
import {
  Share2,
  QrCode,
  KeyRound,
  Download,
  Upload,
  Smartphone,
  LogOut,
  RefreshCw,
  Bell,
  Check,
  Copy,
} from 'lucide-react'
import { choice, t } from './i18n'
import { api, share } from './api'
import {
  backup,
  card,
  secret,
  seal,
  open,
  restore,
  fresh,
  newKeys,
  type Vault,
} from './crypto'
import { current } from './vault'
import type { Profile } from './types'
import { Scanner, QR } from './Qr'
import { Install } from './Install'
export type Actions = {
  p: Profile
  v?: Vault
  run: (fn: () => Promise<void>) => void
  store: (v: Vault, rotate?: boolean) => Promise<void>
  refresh: () => Promise<void>
}
export const invite = (id: string) => location.origin + '/#contact=' + id
export function Share({
  value,
  isKey = false,
}: {
  value: string
  isKey?: boolean
}) {
  const [qr, toggle] = useState(false)
  async function copy() {
    await navigator.clipboard.writeText(value)
    alert(t('copied'))
  }
  return (
    <>
      <div className="row">
        <button
          className="wide"
          onClick={() =>
            share(value)
              .then((c) => {
                if (c) alert(t('copied'))
              })
              .catch(() => {})
          }
        >
          <Share2 />
          {t(isKey ? 'share' : 'invite')}
        </button>
        <button
          aria-label={t('copied')}
          onClick={() => copy().catch(() => alert(t('error')))}
        >
          <Copy />
        </button>
        <button aria-label={t('show')} onClick={() => toggle(!qr)}>
          <QrCode />
        </button>
      </div>
      {qr && <QR value={value} />}
    </>
  )
}
export function ProfilePanel({ a }: { a: Actions }) {
  const { p, v, run, refresh, store } = a
  const ready = v && current(v) === p.fingerprint
  const [name, setName] = useState(p.name),
    [pair, setPair] = useState(''),
    [action, setAction] = useState(''),
    [password, setPassword] = useState('')
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!pair) return
    const [, uid, id, key] = pair.split('.')
    let busy = false,
      stop = false
    const timeout = setTimeout(() => setPair(''), 120000)
    const interval = setInterval(async () => {
      if (busy) return
      busy = true
      try {
        const { packet } = await api<{ packet?: string }>('pair', {
          id,
          action: 'poll',
        })
        if (packet && !stop) {
          const received = JSON.parse(await open(packet, key, uid + id))
          await store(received)
          setPair('')
          alert(t('done'))
        }
      } catch {
        if (!stop) {
          setPair('')
          alert(t('error'))
        }
      } finally {
        busy = false
      }
    }, 1500)
    return () => {
      stop = true
      clearTimeout(timeout)
      clearInterval(interval)
    }
  }, [pair])
  async function send(code: string) {
    const [tag, uid, id, key, ...extra] = code.split('.')
    if (
      !v ||
      !ready ||
      tag !== 'irida-pair1' ||
      uid !== p.id ||
      extra.length ||
      atob(key).length !== 32
    )
      throw Error('qr')
    if (!confirm(t('pairConfirm'))) return
    await api('pair', {
      action: 'send',
      id,
      packet: await seal(JSON.stringify(v), key, uid + id),
    })
    alert(t('done'))
  }
  async function push() {
    const sw = await navigator.serviceWorker.ready
    if (p.push) {
      await (await sw.pushManager.getSubscription())?.unsubscribe()
      await api('push', { subscription: null })
    } else {
      const subscription = await sw.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: p.vapid!,
      })
      await api('push', { subscription })
    }
    await refresh()
  }
  async function handleBackup() {
    if (action === 'backup' && v) {
      const blob = new Blob([await backup(v, password)], {
        type: 'application/json',
      })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = 'irida-' + new Date().toISOString().slice(0, 10) + '.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 5000)
    } else {
      const f = file.current?.files?.[0]
      if (!f) throw Error('file')
      await store(await restore(await f.text(), password, p.id))
      alert(t('done'))
    }
    setPassword('')
    setAction('')
  }
  return (
    <div className="stack">
      <div className="row">
        <input
          aria-label={t('name')}
          maxLength={48}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          disabled={!name.trim() || p.name === name}
          aria-label={t('save')}
          onClick={() =>
            run(async () => {
              await api('profile', { name })
              await refresh()
            })
          }
        >
          <Check />
        </button>
      </div>
      <Share value={invite(p.id)} />
      <label>
        {t('language')}
        <select
          value={choice}
          onChange={(e) => {
            localStorage.setItem('lang', e.target.value)
            location.reload()
          }}
        >
          <option value="">{t('auto')}</option>
          <option value="en">English</option>
          <option value="ru">Русский</option>
          <option value="he">עברית</option>
        </select>
      </label>
      <Install />
      {p.vapid && 'PushManager' in window && (
        <button onClick={() => run(push)}>
          <Bell />
          {t('push')}
          {!!p.push && <Check />}
        </button>
      )}
      <h3>{t('publicKey')}</h3>
      {ready ? (
        <>
          <code>{current(v)}</code>
          <Share value={card(p.id, v.keys[0])} isKey />
        </>
      ) : (
        <p className="warn">{t('missing')}</p>
      )}
      <p>{t('backupNote')}</p>
      {v && (
        <button onClick={() => setAction('backup')}>
          <Download />
          {t('backup')}
        </button>
      )}
      <button onClick={() => setAction('restore')}>
        <Upload />
        {t('restore')}
      </button>
      {action && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            run(handleBackup)
          }}
        >
          {action === 'restore' && <input type="file" required ref={file} />}
          <input
            type="password"
            placeholder={t('pass')}
            minLength={12}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button className="primary">
            {t(action === 'backup' ? 'backup' : 'restore')}
          </button>
        </form>
      )}
      <button
        onClick={() =>
          run(async () => {
            if (confirm(t('rotateWarn')))
              await store(
                v ? { ...v, keys: [newKeys(), ...v.keys] } : fresh(p.id),
                true,
              )
          })
        }
      >
        <RefreshCw />
        {t('rotate')}
      </button>
      <h3>{t('devices')}</h3>
      <button
        onClick={() =>
          run(async () => {
            const id = crypto.randomUUID()
            await api('pair', { id, action: 'start' })
            setPair(['irida-pair1', p.id, id, secret()].join('.'))
          })
        }
      >
        <KeyRound />
        {t('receive')}
      </button>
      {pair && (
        <>
          <p>{t('pairHint')}</p>
          <QR value={pair} />
          <button onClick={() => setPair('')}>{t('close')}</button>
        </>
      )}
      {ready && (
        <>
          <h4>{t('transfer')}</h4>
          <Scanner onRead={(code) => run(() => send(code))} />
        </>
      )}
      {p.devices.map((d) => (
        <div className="row" key={d.device}>
          <Smartphone />
          <span className="wide">
            {d.label} ·{' '}
            {d.device === p.device ? t('here') : d.device.slice(0, 6)}
          </span>
          <button
            title={t('revoke')}
            onClick={() =>
              run(async () => {
                if (!confirm(t('revoke') + '?')) return
                await api('revoke', { device: d.device })
                if (d.device === p.device) location.reload()
                else await refresh()
              })
            }
          >
            <LogOut />
            {d.device === p.device && t('logout')}
          </button>
        </div>
      ))}
    </div>
  )
}
