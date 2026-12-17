import { Hono, type Context } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import { HTTPException } from 'hono/http-exception'
import { bodyLimit } from 'hono/body-limit'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { buildPushPayload } from '@block65/webcrypto-web-push'
import { DurableObject } from 'cloudflare:workers'

export class Inbox extends DurableObject {
  async fetch(req: Request) {
    if (req.headers.get('Upgrade') === 'websocket') {
      const [client, server] = Object.values(new WebSocketPair())
      this.ctx.acceptWebSocket(server, [req.headers.get('device')!])
      return new Response(null, { status: 101, webSocket: client })
    }
    const revoke = req.headers.get('revoke')
    for (const ws of this.ctx.getWebSockets()) {
      if (revoke && this.ctx.getTags(ws).includes(revoke))
        ws.close(4001, 'revoked')
      else ws.send('sync')
    }
    return new Response(null, { status: 204 })
  }
  webSocketMessage(ws: WebSocket) {
    ws.close(1008)
  }
}

type Env = {
  Bindings: {
    DB: D1Database
    INBOX: DurableObjectNamespace<Inbox>
    LOCAL_TEST?: string
    GOOGLE_ID: string
    GOOGLE_SECRET: string
    VAPID_PUBLIC?: string
    VAPID_PRIVATE?: string
    VAPID_SUBJECT?: string
  }
  Variables: { uid: string; device: string }
}
type C = Context<Env>
const app = new Hono<Env>().basePath('/api')
const uuid = () => crypto.randomUUID()
const hash = async (s: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)),
    ),
    (b) => b.toString(16).padStart(2, '0'),
  ).join('')
const sql = (c: C, q: string, ...args: unknown[]) =>
  c.env.DB.prepare(q).bind(...args)
const origin = (c: C) => new URL(c.req.url).origin
const local = (c: C) =>
  c.env.LOCAL_TEST === 'yes' &&
  /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin(c))
const cookie = (c: C, key: string, value: string, maxAge: number) =>
  setCookie(c, key, value, {
    httpOnly: true,
    path: '/',
    sameSite: 'Lax',
    secure: origin(c).startsWith('https:'),
    maxAge,
  })
function check(
  condition: unknown,
  status: 400 | 403 | 409 | 429 = 400,
): asserts condition {
  if (!condition) throw new HTTPException(status)
}
function notify(c: C, uid: string, revoke?: string) {
  c.executionCtx.waitUntil(
    c.env.INBOX.getByName(uid).fetch('https://inbox/sync', {
      headers: revoke ? { revoke } : {},
    }),
  )
}
function both(c: C, peer: string) {
  notify(c, c.var.uid)
  notify(c, peer)
}
async function login(c: C, sub: string, name: string) {
  const uid = await sql(
    c,
    'INSERT INTO users(id,sub,name) VALUES(?,?,?) ON CONFLICT(sub) DO UPDATE SET sub=excluded.sub RETURNING id',
    uuid(),
    sub,
    name.slice(0, 48) || 'Irida',
  ).first<string>('id')
  check(uid)
  // Separate from authentication. A browser identifier alone grants no access.
  const browser = getCookie(c, 'irida-browser') || uuid()
  const device = await hash(uid + ':' + browser)
  const token = uuid() + uuid(),
    ttl = 30 * 86400
  const label =
    (c.req.header('User-Agent') || '').match(
      /Android|iPhone|iPad|Macintosh|Windows|Linux/,
    )?.[0] || 'Web'
  await c.env.DB.batch([
    sql(
      c,
      'DELETE FROM sessions WHERE expires<? OR device=?',
      Date.now(),
      device,
    ),
    sql(
      c,
      'INSERT INTO sessions(token,uid,device,label,expires) VALUES(?,?,?,?,?)',
      await hash(token),
      uid,
      device,
      label,
      Date.now() + ttl * 1000,
    ),
  ])
  cookie(c, 'irida-browser', browser, 365 * 86400)
  cookie(c, 'irida', token, ttl)
  notify(c, uid)
  return c.redirect('/')
}
app.use('*', bodyLimit({ maxSize: 1024 * 1024 }))
app.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store')
  c.header('Referrer-Policy', 'no-referrer')
  if (c.req.method !== 'GET' || c.req.header('Upgrade'))
    check(c.req.header('Origin') === origin(c), 403)
  await next()
})
app.get('/config', (c) =>
  c.json({
    local: local(c),
    google: !!(c.env.GOOGLE_ID && c.env.GOOGLE_SECRET),
  }),
)
app.post('/test', async (c) => {
  check(local(c), 403)
  const name = String((await c.req.parseBody()).name || '').trim()
  check(name.length > 0 && name.length <= 40)
  return login(c, 'local:' + name, name)
})
const jwks = createRemoteJWKSet(
  new URL('https://www.googleapis.com/oauth2/v3/certs'),
)
app.get('/login', async (c) => {
  check(c.env.GOOGLE_ID && c.env.GOOGLE_SECRET)
  const state = uuid()
  const verifier = uuid() + uuid()
  const challenge = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier),
  )
  const code_challenge = btoa(String.fromCharCode(...new Uint8Array(challenge)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
  cookie(c, 'oauth', state, 600)
  cookie(c, 'oauth-verifier', verifier, 600)
  const params = new URLSearchParams({
    client_id: c.env.GOOGLE_ID,
    redirect_uri: origin(c) + '/api/callback',
    scope: 'openid profile',
    response_type: 'code',
    code_challenge,
    code_challenge_method: 'S256',
    state,
    prompt: 'select_account',
  })
  return c.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + params)
})
app.get('/callback', async (c) => {
  const { state, code } = c.req.query()
  const verifier = getCookie(c, 'oauth-verifier')
  check(code && state && verifier && state === getCookie(c, 'oauth'), 403)
  cookie(c, 'oauth-verifier', '', 0)
  cookie(c, 'oauth', '', 0)
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      code,
      code_verifier: verifier,
      client_id: c.env.GOOGLE_ID,
      client_secret: c.env.GOOGLE_SECRET,
      redirect_uri: origin(c) + '/api/callback',
      grant_type: 'authorization_code',
    }),
  })
  check(response.ok, 403)
  const { id_token } = await response.json<{ id_token: string }>()
  const { payload } = await jwtVerify(id_token, jwks, {
    issuer: ['accounts.google.com', 'https://accounts.google.com'],
    audience: c.env.GOOGLE_ID,
    algorithms: ['RS256'],
    requiredClaims: ['sub', 'exp', 'iat'],
  })
  return login(c, payload.sub!, String(payload.name || 'Irida'))
})
app.use('*', async (c, next) => {
  const token = getCookie(c, 'irida')
  const session =
    token &&
    (await sql(
      c,
      'SELECT uid,device FROM sessions WHERE token=? AND expires>?',
      await hash(token),
      Date.now(),
    ).first<{ uid: string; device: string }>())
  if (!session) return c.json({}, 401)
  c.set('uid', session.uid)
  c.set('device', session.device)
  await next()
})
app.get('/socket', (c) => {
  check(c.req.header('Upgrade') === 'websocket')
  return c.env.INBOX.getByName(c.var.uid).fetch('https://inbox/', {
    headers: { Upgrade: 'websocket', device: c.var.device },
  })
})
app.get('/me', async (c) => {
  const { uid, device } = c.var
  const [me, contacts, devices] = await c.env.DB.batch([
    sql(
      c,
      'SELECT id,name,fingerprint, push IS NOT NULL AS push FROM users JOIN sessions ON users.id=sessions.uid WHERE device=?',
      device,
    ),
    sql(
      c,
      `SELECT u.id,u.name,u.fingerprint,
 EXISTS(SELECT 1 FROM modes WHERE device=? AND peer=u.id) AS secure,
 EXISTS(SELECT 1 FROM modes m JOIN sessions s ON m.device=s.device WHERE s.uid=u.id AND m.peer=? AND s.expires>?) AS peerSecure,
 MAX(t.created) AS last, COUNT(CASE WHEN t.recipient=? AND t.status<2 THEN 1 END) AS unread
 FROM contacts c JOIN users u ON c.peer=u.id LEFT JOIN messages t ON
 (t.sender=c.owner AND t.recipient=c.peer AND t.hideSender=0) OR
 (t.recipient=c.owner AND t.sender=c.peer AND t.hideRecipient=0)
 WHERE c.owner=? GROUP BY u.id ORDER BY last DESC,u.name`,
      device,
      uid,
      Date.now(),
      uid,
      uid,
    ),
    sql(
      c,
      'SELECT device,label FROM sessions WHERE uid=? AND expires>?',
      uid,
      Date.now(),
    ),
  ])
  return c.json({
    ...(me.results[0] as object),
    contacts: contacts.results,
    device,
    devices: devices.results,
    vapid: c.env.VAPID_PUBLIC,
  })
})
app.post('/profile', async (c) => {
  const { name, fingerprint, old } = await c.req.json<{
    name?: string
    fingerprint?: string
    old: string | null
  }>()
  if (name !== undefined) {
    check(typeof name === 'string' && name.trim() && name.length <= 48)
    await sql(
      c,
      'UPDATE users SET name=? WHERE id=?',
      name.trim(),
      c.var.uid,
    ).run()
  } else {
    check(typeof fingerprint === 'string' && fingerprint.length === 44)
    const r = await sql(
      c,
      'UPDATE users SET fingerprint=? WHERE id=? AND fingerprint IS ?',
      fingerprint,
      c.var.uid,
      old,
    ).run()
    check(r.meta.changes, 409)
  }
  const peers = await sql(
    c,
    'SELECT owner FROM contacts WHERE peer=?',
    c.var.uid,
  ).all<{ owner: string }>()
  for (const { owner } of peers.results) notify(c, owner)
  notify(c, c.var.uid)
  return c.json({})
})
app.post('/revoke', async (c) => {
  const { device } = await c.req.json<{ device: string }>()
  await sql(
    c,
    'DELETE FROM sessions WHERE device=? AND uid=?',
    device,
    c.var.uid,
  ).run()
  if (device === c.var.device) cookie(c, 'irida', '', 0)
  notify(c, c.var.uid, device)
  return c.json({})
})
app.post('/pair', async (c) => {
  const { id, action, packet } = await c.req.json<{
      id: string
      action: string
      packet?: string
    }>(),
    { uid, device } = c.var
  check(typeof id === 'string' && id.length === 36)
  const now = Date.now()
  await sql(c, 'DELETE FROM transfers WHERE expires<?', now).run()
  if (action === 'start') {
    await c.env.DB.batch([
      sql(c, 'DELETE FROM transfers WHERE device=?', device),
      sql(
        c,
        'INSERT INTO transfers(id,uid,device,expires) VALUES(?,?,?,?)',
        id,
        uid,
        device,
        now + 120000,
      ),
    ])
  } else if (action === 'send') {
    check(typeof packet === 'string')
    const r = await sql(
      c,
      'UPDATE transfers SET packet=? WHERE id=? AND uid=? AND device<>? AND packet IS NULL AND expires>?',
      packet,
      id,
      uid,
      device,
      now,
    ).run()
    check(r.meta.changes, 409)
  } else {
    const row = await sql(
      c,
      'DELETE FROM transfers WHERE id=? AND uid=? AND device=? AND expires>? AND packet IS NOT NULL RETURNING packet',
      id,
      uid,
      device,
      now,
    ).first()
    return c.json(row || {})
  }
  return c.json({})
})
app.post('/contacts', async (c) => {
  const { peer } = await c.req.json<{ peer: string }>(),
    { uid } = c.var
  check(
    peer !== uid &&
      (await sql(c, 'SELECT id FROM users WHERE id=?', peer).first()),
  )
  await sql(c, 'INSERT OR IGNORE INTO contacts VALUES(?,?)', uid, peer).run()
  notify(c, uid)
  return c.json({})
})
app.use('/chat/:peer/*', async (c, next) => {
  check(
    await sql(
      c,
      'SELECT 1 FROM contacts WHERE owner=? AND peer=?',
      c.var.uid,
      c.req.param('peer'),
    ).first(),
    403,
  )
  await next()
})
app.post('/chat/:peer/mode', async (c) => {
  const { secure } = await c.req.json<{ secure: boolean }>(),
    peer = c.req.param('peer')
  await sql(
    c,
    secure
      ? 'INSERT OR IGNORE INTO modes VALUES(?,?)'
      : 'DELETE FROM modes WHERE device=? AND peer=?',
    c.var.device,
    peer,
  ).run()
  both(c, peer)
  return c.json({})
})
// Apply the same visibility rule to the timeline, quoted messages and new replies.
const visible = (alias: 'm' | 'q') => `((
  ${alias}.sender=? AND ${alias}.recipient=? AND ${alias}.hideSender=0
) OR (
  ${alias}.recipient=? AND ${alias}.sender=? AND ${alias}.hideRecipient=0
))`
app.get('/chat/:peer/history', async (c) => {
  const peer = c.req.param('peer'),
    { uid } = c.var
  const participants = [uid, peer, uid, peer]
  const r = await sql(
    c,
    `SELECT m.seq,m.id,m.sender,m.recipient,m.created,m.encrypted,m.payload,m.status,m.replyTo,
      CASE WHEN q.id IS NOT NULL THEN json_object(
        'seq',q.seq,'id',q.id,'sender',q.sender,'recipient',q.recipient,
        'created',q.created,'encrypted',q.encrypted,'payload',q.payload,
        'status',q.status,'replyTo',q.replyTo
      ) END AS original
    FROM messages m LEFT JOIN messages q ON q.id=m.replyTo AND q.seq<m.seq AND ${visible('q')}
    WHERE ${visible('m')} AND m.seq<? ORDER BY m.seq DESC LIMIT 40`,
    ...participants,
    ...participants,
    Number(c.req.query('before') || Number.MAX_SAFE_INTEGER),
  ).all<{ original: string | null }>()
  return c.json(
    r.results.reverse().map(({ original, ...row }) => ({
      ...row,
      original: original ? JSON.parse(original) : null,
    })),
  )
})
app.post('/chat/:peer/send', async (c) => {
  const { uid, device } = c.var,
    peer = c.req.param('peer')
  const {
    id,
    payload,
    encrypted,
    mine,
    theirs,
    replyTo = null,
  } = await c.req.json<{
    replyTo?: string | null
    id: string
    payload: string
    encrypted: boolean
    mine: string | null
    theirs: string | null
  }>()
  check(
    typeof id === 'string' &&
      /^[a-f0-9-]{36}$/.test(id) &&
      (replyTo === null ||
        (typeof replyTo === 'string' && /^[a-f0-9-]{36}$/.test(replyTo))) &&
      typeof encrypted === 'boolean' &&
      typeof payload === 'string' &&
      payload.trim() &&
      payload.length <= (encrypted ? 40000 : 4000),
  )
  const rate = await sql(
    c,
    `INSERT INTO send_limits(uid,started,sent) VALUES(?,?,1)
    ON CONFLICT(uid) DO UPDATE SET
      sent=CASE WHEN excluded.started-started>=60000 THEN 1 ELSE sent+1 END,
      started=CASE WHEN excluded.started-started>=60000 THEN excluded.started ELSE started END
    WHERE sent<60 OR excluded.started-started>=60000 RETURNING sent`,
    uid,
    Date.now(),
  ).first()
  check(rate, 429)
  const [r] = await c.env.DB.batch([
    sql(
      c,
      `INSERT INTO messages(id,sender,recipient,created,encrypted,payload,replyTo)
 SELECT ?,?,?,?,?,?,? WHERE (? IS NULL OR EXISTS(SELECT 1 FROM messages q WHERE q.id=? AND ${visible('q')}))
 AND EXISTS(SELECT 1 FROM modes WHERE device=? AND peer=?)=?
 AND (?=0 OR ((SELECT fingerprint FROM users WHERE id=?)=? AND (SELECT fingerprint FROM users WHERE id=?)=?))`,
      id,
      uid,
      peer,
      Date.now(),
      +encrypted,
      payload,
      replyTo,
      replyTo,
      replyTo,
      uid,
      peer,
      uid,
      peer,
      device,
      peer,
      +encrypted,
      +encrypted,
      uid,
      mine,
      peer,
      theirs,
    ),
    sql(
      c,
      'INSERT OR IGNORE INTO contacts SELECT ?,? WHERE EXISTS(SELECT 1 FROM messages WHERE id=? AND sender=?)',
      peer,
      uid,
      id,
      uid,
    ),
  ])
  check(r.meta.changes, 409)
  both(c, peer)
  c.executionCtx.waitUntil(push(c, peer))
  return c.json({})
})
app.post('/chat/:peer/status', async (c) => {
  const { seq, status, encrypted } = await c.req.json<{
      seq: number
      status: number
      encrypted: boolean
    }>(),
    peer = c.req.param('peer')
  check(status === 1 || status === 2)
  const r = await sql(
    c,
    'UPDATE messages SET status=? WHERE sender=? AND recipient=? AND seq<=? AND status<? AND hideRecipient=0 AND (encrypted=0 OR ?=1)',
    status,
    peer,
    c.var.uid,
    seq,
    status,
    +(status === 1 || !!encrypted),
  ).run()
  if (r.meta.changes) both(c, peer)
  return c.json({})
})
app.post('/chat/:peer/delete', async (c) => {
  const { id, everyone } = await c.req.json<{
      id: string
      everyone: boolean
    }>(),
    peer = c.req.param('peer'),
    { uid } = c.var
  if (everyone)
    await sql(
      c,
      'DELETE FROM messages WHERE sender=? AND recipient=? AND id=?',
      uid,
      peer,
      id,
    ).run()
  else
    await sql(
      c,
      `UPDATE messages SET hideSender=CASE WHEN sender=? THEN 1 ELSE hideSender END,
 hideRecipient=CASE WHEN recipient=? THEN 1 ELSE hideRecipient END WHERE id=? AND ((sender=? AND recipient=?) OR (sender=? AND recipient=?))`,
      uid,
      uid,
      id,
      uid,
      peer,
      peer,
      uid,
    ).run()
  both(c, peer)
  return c.json({})
})
app.post('/push', async (c) => {
  const { subscription } = await c.req.json<{
    subscription: { endpoint: string } | null
  }>()
  if (subscription) {
    const url = new URL(subscription.endpoint)
    check(
      url.protocol === 'https:' &&
        !url.port &&
        !url.username &&
        !url.password &&
        /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)?push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(
          url.hostname,
        ),
    )
  }
  await sql(
    c,
    'UPDATE sessions SET push=? WHERE device=?',
    subscription ? JSON.stringify(subscription) : null,
    c.var.device,
  ).run()
  return c.json({})
})
async function push(c: C, peer: string) {
  const {
    VAPID_PUBLIC: publicKey,
    VAPID_PRIVATE: privateKey,
    VAPID_SUBJECT: subject,
  } = c.env
  if (!publicKey || !privateKey || !subject) return
  const devices = await sql(
    c,
    'SELECT device,push FROM sessions WHERE uid=? AND push IS NOT NULL AND expires>?',
    peer,
    Date.now(),
  ).all<{ device: string; push: string }>()
  await Promise.allSettled(
    devices.results.map(async (d) => {
      const sub = JSON.parse(d.push)
      const payload = await buildPushPayload(
        { data: 'irida', options: { ttl: 120 } },
        sub,
        { subject, publicKey, privateKey },
      )
      const res = await fetch(sub.endpoint, { ...payload, redirect: 'error' })
      if ([404, 410].includes(res.status))
        await sql(
          c,
          'UPDATE sessions SET push=NULL WHERE device=?',
          d.device,
        ).run()
    }),
  )
}
export default app
