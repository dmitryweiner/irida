import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Plus,
  MessagesSquare,
  ContactRound,
  UserRound,
  Lock,
  ArrowRight,
  Send,
} from 'lucide-react'
import { t, lang } from './i18n'
import { api } from './api'
import { initialize, save } from './vault'
import type { Vault } from './crypto'
import { Chat } from './Chat'
import { ProfilePanel, Share, invite, type Actions } from './Profile'
import { Scanner } from './Qr'
import { Install } from './Install'
import { Avatar, Modal } from './ui'
import type { Profile } from './types'
import './style.css'
type Config = { google: boolean; local: boolean }
function Login({ config }: { config: Config }) {
  useEffect(() => {
    if (location.hash.startsWith('#contact='))
      sessionStorage.setItem('pending', location.hash)
  }, [])
  return (
    <main className="login">
      <div className="stack">
        <img src="/mark.svg" alt="" />
        <h1>irida</h1>
        <p>{t('intro')}</p>
        {config.google ? (
          <a href="/api/login" className="primary">
            {t('google')}
            <ArrowRight />
          </a>
        ) : (
          <small>{t('setup')}</small>
        )}
        <Install />
        {config.local && (
          <form action="/api/test" method="post" className="row">
            <input
              name="name"
              placeholder={t('demo')}
              maxLength={40}
              required
            />
            <button className="primary" aria-label={t('send')}>
              <ArrowRight />
            </button>
          </form>
        )}
      </div>
    </main>
  )
}
function App() {
  const [p, profile] = useState<Profile>(),
    [v, vault] = useState<Vault>(),
    [config, configure] = useState<Config>()
  const [modal, show] = useState(''),
    [link, input] = useState(''),
    [active, select] = useState(''),
    [tab, switchTab] = useState<'chats' | 'contacts'>('chats')
  const [revision, bump] = useState(0),
    [offline, disconnect] = useState(false),
    [error, fail] = useState(false)
  const serial = useRef(0)
  const refresh = useCallback(async () => {
    const n = ++serial.current
    try {
      const data = await api<Profile>('me')
      const keys = await initialize(data)
      if (n !== serial.current) return
      profile(data)
      configure(undefined)
      // A status notification should not trigger decryption of the whole log.
      vault((previous) =>
        JSON.stringify(previous) === JSON.stringify(keys) ? previous : keys,
      )
      bump((x) => x + 1)
      fail(false)
    } catch (e) {
      if (n !== serial.current) return
      if ((e as Error).message === '401') {
        profile(undefined)
        vault(undefined)
        const settings = await api<Config>('config')
        if (n === serial.current) configure(settings)
      } else {
        fail(true)
        throw e
      }
    }
  }, [])
  function run(fn: () => Promise<void>) {
    fn().catch(() => {
      alert(t('error'))
      refresh().catch(() => {})
    })
  }
  useEffect(() => {
    refresh().catch(() => {})
  }, [])
  const uid = p?.id
  useEffect(() => {
    if (!uid) return
    disconnect(false)
    let closed = false,
      socket: WebSocket,
      timer: number
    function sync() {
      refresh().catch(() => {})
    }
    function onVisible() {
      if (!document.hidden) sync()
    }
    function connect() {
      socket = new WebSocket(
        location.origin.replace(/^http/, 'ws') + '/api/socket',
      )
      socket.onmessage = sync
      socket.onopen = () => {
        disconnect(false)
        sync()
      }
      socket.onclose = (event) => {
        if (!closed) {
          if (event.code === 4001) {
            location.reload()
            return
          }
          disconnect(true)
          onVisible()
          timer = window.setTimeout(() => {
            sync()
            connect()
          }, 3500)
        }
      }
    }
    function incoming() {
      const pending = location.hash || sessionStorage.getItem('pending')
      if (pending?.startsWith('#contact=')) {
        sessionStorage.removeItem('pending')
        input(location.origin + '/' + pending)
        show('add')
        history.replaceState(null, '', '/')
      }
    }
    incoming()
    connect()
    window.addEventListener('hashchange', incoming)
    document.addEventListener('visibilitychange', onVisible)
    const interval = setInterval(() => {
      if (!document.hidden) sync()
    }, 60000)
    return () => {
      closed = true
      clearInterval(interval)
      clearTimeout(timer)
      socket.close()
      window.removeEventListener('hashchange', incoming)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [uid])
  if (config) return <Login config={config} />
  if (!p)
    return (
      <main className="login">
        {error ? (
          <button onClick={() => location.reload()}>{t('error')}</button>
        ) : (
          <img src="/mark.svg" alt="irida" />
        )}
      </main>
    )
  const a: Actions = {
    p,
    v,
    run,
    refresh,
    store: async (data, rotate) => {
      await save(p, data, rotate)
      await refresh()
    },
  }
  const contact = p.contacts.find((c) => c.id === active)
  async function add(raw: string) {
    const url = new URL(raw.trim())
    if (url.origin !== location.origin || !url.hash.startsWith('#contact='))
      throw Error()
    const peer = url.hash.slice(9)
    await api('contacts', { peer })
    await refresh()
    select(peer)
    show('')
    input('')
    switchTab('chats')
  }
  const list =
    tab === 'contacts'
      ? [...p.contacts].sort((a, b) => a.name.localeCompare(b.name, lang))
      : p.contacts
  return (
    <main className={contact ? 'selected' : ''}>
      <aside>
        <header>
          <img src="/mark.svg" alt="" />
          <h1 className="wide">irida</h1>
          <button
            className="icon primary"
            aria-label={t('add')}
            onClick={() => show('add')}
          >
            <Plus />
          </button>
        </header>
        <h2>{t(tab)}</h2>
        <div className="people">
          {list.map((c) => (
            <button
              key={c.id}
              className={'person ' + (c.id === active ? 'selected' : '')}
              onClick={() => select(c.id)}
            >
              <Avatar name={c.name} />
              <div className="wide">
                <strong dir="auto">{c.name}</strong>
                <small>
                  {c.secure ? <Lock /> : null}
                  {t(c.secure ? 'secure' : 'plain')}
                </small>
              </div>
              <div>
                {c.last && (
                  <small>
                    {new Date(c.last).toLocaleDateString(lang, {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </small>
                )}
                {c.unread > 0 && <b>{c.unread}</b>}
              </div>
            </button>
          ))}
          {!list.length && (
            <div className="empty stack">
              <div className="stamp">
                <Send />
              </div>
              <h3>{t('empty')}</h3>
              <p>{t('hint')}</p>
              <button className="primary" onClick={() => show('add')}>
                <Plus />
                {t('add')}
              </button>
            </div>
          )}
        </div>
        <nav>
          {(
            [
              ['chats', MessagesSquare],
              ['contacts', ContactRound],
              ['me', UserRound],
            ] as const
          ).map(([k, Icon]) => (
            <button
              key={k}
              className={tab === k ? 'green' : ''}
              onClick={() => (k === 'me' ? show('me') : switchTab(k))}
            >
              <Icon />
              {t(k)}
            </button>
          ))}
        </nav>
      </aside>
      {contact ? (
        <Chat
          key={contact.id}
          a={a}
          c={contact}
          revision={revision}
          back={() => select('')}
          profile={() => show('me')}
        />
      ) : (
        <section className="placeholder">
          <img src="/mark.svg" alt="" />
          {t('choose')}
        </section>
      )}
      {(offline || error) && <small className="toast">{t('waiting')}</small>}
      {modal === 'add' && (
        <Modal title={t('add')} close={() => show('')}>
          <input
            value={link}
            onChange={(e) => input(e.target.value)}
            placeholder={t('link')}
          />
          <button
            className="primary"
            disabled={!link}
            onClick={() => run(() => add(link))}
          >
            {t('add')}
          </button>
          <Scanner onRead={(s) => run(() => add(s))} />
          <h3>{p.name}</h3>
          <Share value={invite(p.id)} />
        </Modal>
      )}
      {modal === 'me' && (
        <Modal title={t('me')} close={() => show('')}>
          <ProfilePanel a={a} />
        </Modal>
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js')
