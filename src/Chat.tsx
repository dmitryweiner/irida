import { useEffect, useState, useRef, useLayoutEffect } from 'react'
import {
  ArrowLeft,
  ArrowDown,
  Reply,
  X,
  ArrowUp,
  Check,
  CheckCheck,
  Lock,
  LockOpen,
  Ellipsis,
  KeyRound,
  Trash2,
} from 'lucide-react'
import { api } from './api'
import { card, encrypt, fingerprint, parseCard, type Vault } from './crypto'
import { t, lang } from './i18n'
import { Share, type Actions } from './Profile'
import { Scanner } from './Qr'
import { current, save } from './vault'
import type { Contact, Message } from './types'
import { Avatar, Modal } from './ui'
import { Quote, useBody } from './MessageBody'
const time = new Intl.DateTimeFormat(lang, {
  hour: '2-digit',
  minute: '2-digit',
})
const day = new Intl.DateTimeFormat(lang, { dateStyle: 'medium' })
function Bubble({
  m,
  peer,
  vault,
  select,
  jump,
}: {
  m: Message
  peer: Contact
  vault?: Vault
  select: (message: Message) => void
  jump: (message: Message) => void
}) {
  const mine = m.sender !== peer.id
  const { text, visible } = useBody(m, vault)
  const original = m.original?.id === m.replyTo ? m.original : null
  return (
    <div className={'bubble ' + (mine ? 'mine' : '')} id={'message-' + m.seq}>
      {visible &&
        m.replyTo &&
        (original ? (
          <button
            className="quote-link"
            aria-label={t('jump')}
            onClick={() => jump(original)}
          >
            <Quote
              message={original}
              vault={vault}
              peerId={peer.id}
              peerName={peer.name}
            />
          </button>
        ) : (
          <small className="gone">{t('originalGone')}</small>
        ))}
      <button className="message-body" onClick={() => select(m)}>
        <span dir="auto">{visible ? text : <i>{text}</i>}</span>
        <small>
          {!!m.encrypted && <Lock />}
          {time.format(m.created)}
          {mine &&
            (m.status ? (
              <CheckCheck
                aria-label={t(m.status === 2 ? 'read' : 'delivered')}
                className={m.status === 2 ? 'read' : ''}
              />
            ) : (
              <Check aria-label={t('sent')} />
            ))}
        </small>
      </button>
    </div>
  )
}
export function Chat({
  a,
  c,
  revision,
  back,
  profile,
}: {
  a: Actions
  c: Contact
  revision: number
  back: () => void
  profile: () => void
}) {
  const { p, v, run, refresh } = a
  const [messages, setMessages] = useState<Message[]>([]),
    [limit, setLimit] = useState(1),
    [more, setMore] = useState(false)
  const [body, set] = useState(''),
    [sending, busy] = useState(false),
    [importing, setImporting] = useState(false),
    [keys, show] = useState(false),
    [pub, input] = useState(''),
    [selected, select] = useState<Message>(),
    [reply, setReply] = useState<Message>(),
    [anchor, setAnchor] = useState<number>()
  const composer = useRef<HTMLTextAreaElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const timeline = useRef<HTMLDivElement>(null)
  const follow = useRef(true)
  const last = useRef(0)
  const lastActivity = useRef(c.last)
  const pendingScroll = useRef<'end' | number | null>(null)
  const availableVault = c.secure ? v : undefined
  function reveal(seq: number) {
    const element = document.getElementById('message-' + seq)
    if (!element) return false
    follow.current = false
    element.scrollIntoView({ block: 'center' })
    element.animate(
      [
        { outline: '2px solid var(--accent)' },
        { outline: '2px solid transparent' },
      ],
      { duration: 1600 },
    )
    return true
  }
  function jump(m: Message) {
    if (!reveal(m.seq)) {
      setAnchor(m.seq)
      setLimit(1)
    }
  }
  function latest() {
    setAnchor(undefined)
    setLimit(1)
    last.current = 0
  }
  useEffect(() => {
    if (reply) composer.current?.focus()
  }, [reply])
  // Wait for the new rows to be committed before measuring the scroll height.
  useLayoutEffect(() => {
    const target = pendingScroll.current
    pendingScroll.current = null
    if (target === 'end' && log.current) {
      follow.current = true
      log.current.scrollTop = log.current.scrollHeight
    } else if (typeof target === 'number') reveal(target)
  }, [messages])

  // Decryption, quote previews and changes to the composer can resize the log.
  useLayoutEffect(() => {
    const container = log.current!
    const observer = new ResizeObserver(() => {
      if (follow.current) container.scrollTop = container.scrollHeight
    })
    observer.observe(container)
    observer.observe(timeline.current!)
    return () => observer.disconnect()
  }, [])
  const path = 'chat/' + c.id + '/'
  const ready = v && current(v) === p.fingerprint
  const theirs = v?.contacts[c.id]?.[0]
  const changed = theirs && fingerprint(theirs) !== c.fingerprint
  const trusted = ready && theirs && !changed
  useEffect(() => {
    const newActivity = (c.last ?? 0) > (lastActivity.current ?? 0)
    lastActivity.current = c.last
    if (anchor && newActivity) {
      latest()
      return
    }
    let active = true
    async function sync() {
      let rows: Message[] = [],
        page: Message[] = []
      for (let i = 0; i < limit; i++) {
        const before = rows[0]?.seq ?? (anchor ? anchor + 1 : undefined)
        page = await api<Message[]>(
          path + 'history' + (before ? '?before=' + before : ''),
        )
        if (!active) return
        rows = page.concat(rows)
        if (page.length < 40) break
      }
      setMore(page.length === 40)
      const seq = rows.at(-1)?.seq || 0
      if (anchor && last.current !== anchor) {
        last.current = anchor
        pendingScroll.current = anchor
      } else if (!anchor && seq > last.current) {
        last.current = seq
        pendingScroll.current = 'end'
      }
      setMessages(rows)
      const encrypted = !!(c.secure && v)
      const incoming = rows.filter((m) => m.sender === c.id)
      if (incoming.some((m) => m.status === 0))
        await api(path + 'status', { seq, status: 1 })
      if (
        !document.hidden &&
        incoming.some((m) => m.status < 2 && (!m.encrypted || encrypted))
      )
        await api(path + 'status', { seq, status: 2, encrypted })
    }
    run(sync)
    return () => {
      active = false
    }
  }, [revision, limit, anchor, c.last])
  async function setEncryption(secure: boolean) {
    await api(path + 'mode', { secure })
    await refresh()
    show(false)
  }
  async function toggle() {
    if (!c.secure && !trusted) {
      show(true)
      return
    }
    if (c.secure && !confirm(t('confirmOff'))) return
    await setEncryption(!c.secure)
  }
  async function accept(raw: string) {
    if (!v || !ready || importing) return
    const key = raw.trim()
    parseCard(c.id, key)
    if (fingerprint(key) !== c.fingerprint) throw Error('mismatch')
    if (!confirm(t('compare') + '\n\n' + fingerprint(key))) return
    setImporting(true)
    try {
      await save(p, { ...v, contacts: { ...v.contacts, [c.id]: [key] } })
      await setEncryption(true)
      input('')
    } finally {
      setImporting(false)
    }
  }
  async function send() {
    if (!body.trim() || sending || importing) return
    if (c.secure && !trusted) {
      show(true)
      return
    }
    if (
      !c.secure &&
      (reply?.encrypted ||
        c.peerSecure ||
        messages.findLast((m) => m.sender === c.id)?.encrypted) &&
      !confirm(t('warn'))
    )
      return
    busy(true)
    try {
      const id = crypto.randomUUID()
      const payload = c.secure
        ? await encrypt(v!, c.id, id, body, reply?.id)
        : body
      await api(path + 'send', {
        id,
        payload,
        replyTo: reply?.id,
        encrypted: !!c.secure,
        mine: p.fingerprint,
        theirs: c.fingerprint,
      })
      set('')
      setReply(undefined)
      if (anchor) latest()
      await refresh()
    } finally {
      busy(false)
    }
  }
  async function erase(everyone: boolean) {
    if (!selected) return
    await api(path + 'delete', { id: selected.id, everyone })
    if (reply?.id === selected.id) setReply(undefined)
    select(undefined)
    await refresh()
  }
  return (
    <section className="chat">
      <header>
        <button
          className="icon mobile back"
          aria-label={t('back')}
          onClick={back}
        >
          <ArrowLeft />
        </button>
        <Avatar name={c.name} />
        <div className="wide">
          <strong dir="auto">{c.name}</strong>
          <small>{t(c.peerSecure ? 'peerOn' : 'peerOff')}</small>
        </div>
        <button
          className={'icon ' + (c.secure ? 'on' : '')}
          aria-label={t(c.secure ? 'disable' : 'enable')}
          disabled={importing}
          onClick={() => run(toggle)}
        >
          {c.secure ? <Lock /> : <LockOpen />}
        </button>
        <button
          className="icon"
          aria-label={t('more')}
          onClick={() => show(true)}
        >
          <Ellipsis />
        </button>
      </header>
      {changed && (
        <button className="warn" onClick={() => show(true)}>
          {t('changed')}
        </button>
      )}
      <div
        className="log"
        ref={log}
        onScroll={(e) => {
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.clientHeight - el.scrollTop < 2
        }}
      >
        <div className="timeline" ref={timeline}>
          {more && (
            <button onClick={() => setLimit((n) => n + 1)}>{t('older')}</button>
          )}
          {messages.map((m, i) => {
            return (
              <div key={m.id}>
                {(!i ||
                  day.format(m.created) !==
                    day.format(messages[i - 1].created)) && (
                  <div className="date">{day.format(m.created)}</div>
                )}
                <Bubble
                  m={m}
                  peer={c}
                  vault={availableVault}
                  select={select}
                  jump={jump}
                />
              </div>
            )
          })}
        </div>
      </div>
      {anchor && (
        <button className="flat" onClick={latest}>
          <ArrowDown />
          {t('latest')}
        </button>
      )}
      {!c.secure && messages.some((m) => m.encrypted) && (
        <button className="flat" onClick={() => run(toggle)}>
          <Lock />
          {t('enable')}
        </button>
      )}
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault()
          run(send)
        }}
      >
        {reply && (
          <div className="reply-bar">
            <Reply />
            <Quote
              message={reply}
              vault={availableVault}
              peerName={c.name}
              peerId={c.id}
            />
            <button
              type="button"
              className="icon"
              aria-label={t('cancelReply')}
              disabled={sending}
              onClick={() => {
                setReply(undefined)
                composer.current?.focus()
              }}
            >
              <X />
            </button>
          </div>
        )}
        <span className={c.secure ? 'green' : ''}>
          {c.secure ? <Lock /> : <LockOpen />}
          {t(c.secure ? 'secure' : 'plain')}
        </span>
        <textarea
          dir="auto"
          rows={1}
          ref={composer}
          readOnly={sending}
          placeholder={t('message')}
          value={body}
          maxLength={4000}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && !e.nativeEvent.isComposing && !sending)
              setReply(undefined)
            if (
              e.key === 'Enter' &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing &&
              matchMedia('(pointer:fine)').matches
            ) {
              e.preventDefault()
              run(send)
            }
          }}
          onChange={(e) => set(e.target.value)}
        />
        <button
          disabled={!body.trim() || sending || importing}
          className="primary icon"
          aria-label={t('send')}
        >
          <ArrowUp />
        </button>
      </form>
      {keys && (
        <Modal title={t('security')} close={() => show(false)}>
          {!ready ? (
            <>
              <p>{t('missing')}</p>
              <button onClick={profile}>{t('me')}</button>
            </>
          ) : (
            <>
              <p>{t('exchange')}</p>
              <h4>{t('publicKey')}</h4>
              <code>{current(v)}</code>
              <Share value={card(p.id, v.keys[0])} isKey />
              <h4>{c.name}</h4>
              {trusted && <code>{fingerprint(theirs)}</code>}
              {changed && <p className="warn">{t('changed')}</p>}
              <textarea
                placeholder={t('paste')}
                value={pub}
                onChange={(e) => input(e.target.value)}
              />
              <div className="row">
                <button
                  disabled={!pub.trim() || importing}
                  onClick={() => run(() => accept(pub))}
                >
                  <KeyRound />
                  {t('import')}
                </button>
                <Scanner onRead={(s) => run(() => accept(s))} />
              </div>
            </>
          )}
          {(!!c.secure || trusted) && (
            <button
              className="primary"
              disabled={importing}
              onClick={() => run(toggle)}
            >
              {t(c.secure ? 'disable' : 'enable')}
            </button>
          )}
        </Modal>
      )}
      {selected && (
        <Modal title={t('message')} close={() => select(undefined)}>
          <button
            disabled={sending}
            onClick={() => {
              setReply(selected)
              select(undefined)
            }}
          >
            <Reply />
            {t('reply')}
          </button>
          <button onClick={() => run(() => erase(false))}>
            <Trash2 />
            {t('remove')}
          </button>
          {selected.sender === p.id && (
            <button className="danger" onClick={() => run(() => erase(true))}>
              <Trash2 />
              {t('everyone')}
            </button>
          )}
        </Modal>
      )}
    </section>
  )
}
