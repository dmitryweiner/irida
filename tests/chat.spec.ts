import { test, expect, type Page } from '@playwright/test'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
const button = (p: Page, name: string) =>
  p.getByRole('button', { name, exact: true })
async function login(p: Page, name: string) {
  p.on('pageerror', (e) => console.error(e))
  p.on('response', (r) => {
    if (r.status() >= 400 && r.status() !== 401)
      console.log(r.status(), r.url())
  })
  p.on('dialog', (d) => d.accept())
  await p.goto('/')
  await p.getByPlaceholder('Local test account').fill(name)
  await button(p, 'Send').click()
  await expect(button(p, 'Profile')).toBeVisible()
}
async function qr(p: Page, index: number) {
  await button(p, 'Show QR code').nth(index).click()
  const src = await p.locator('img.qr').getAttribute('src')
  const { data, width: w } = PNG.sync.read(
    Buffer.from(src!.split(',')[1], 'base64'),
  )
  const value = jsQR(new Uint8ClampedArray(data), w, w)
  expect(value).toBeTruthy()
  await button(p, 'Show QR code').nth(index).click()
  return value!.data
}
async function send(p: Page, s: string) {
  await p.getByPlaceholder('Message', { exact: true }).fill(s)
  await button(p, 'Send').click()
  await expect(p.getByText(s, { exact: true })).toBeVisible()
}
test('two accounts, key exchange, independent modes and history', async ({
  page: a,
  browser,
}) => {
  const b = await browser.newPage({
    locale: 'en-US',
    viewport: { width: 390, height: 844 },
  })
  const id = Date.now()
  await login(a, 'alice' + id)
  await login(b, 'bob' + id)
  await button(b, 'Profile').click()
  const link = await qr(b, 0),
    bk = await qr(b, 1)
  await button(b, 'Close').click()
  await button(a, 'Profile').click()
  const ak = await qr(a, 1)
  await button(a, 'Close').click()
  await button(a, 'Add contact').first().click()
  await a.getByPlaceholder('Contact link').fill(link)
  await a.locator('dialog .primary').click()
  await send(a, 'hello')
  await b.getByText('alice' + id).click()
  await expect(b.getByText('hello')).toBeVisible()
  for (const [page, key] of [
    [a, bk],
    [b, ak],
  ] as const) {
    await button(page, 'Enable encryption').first().click()
    await page.getByPlaceholder('Paste a public key').fill(key)
    if (page === a) {
      page.removeAllListeners('dialog')
      page.once('dialog', (dialog) => dialog.dismiss())
      await button(page, 'Import public key').click()
      await expect(page.locator('dialog')).toBeVisible()
      await expect(page.locator('dialog .primary')).toHaveCount(0)
      page.on('dialog', (dialog) => dialog.accept())
    }
    await button(page, 'Import public key').click()
    await expect(page.locator('dialog')).toHaveCount(0)
    await expect(button(page, 'Disable encryption')).toBeVisible()
    if (page === a) await expect(button(b, 'Enable encryption')).toBeVisible()
  }
  const outgoing = a.waitForRequest((r) => r.url().endsWith('/send'))
  await send(a, 'private text')
  const packet = (await outgoing).postDataJSON()
  expect(packet.encrypted).toBe(true)
  expect(packet.payload).not.toContain('private text')
  await expect(
    b.locator('.message-body').getByText('private text'),
  ).toBeVisible()
  await b.locator('.message-body').filter({ hasText: 'private text' }).click()
  await button(b, 'Reply').click()
  await expect(b.locator('.reply-bar')).toContainText('private text')
  const protectedSend = b.waitForRequest((r) => r.url().endsWith('/send'))
  await send(b, 'protected response')
  const protectedPacket = (await protectedSend).postDataJSON()
  expect(protectedPacket.replyTo).toBe(packet.id)
  expect(JSON.stringify(protectedPacket)).not.toContain('private text')
  await expect(a.locator('.quote-link')).toContainText('private text')
  await expect(a.getByText('protected response', { exact: true })).toBeVisible()
  await b.locator('.message-body').filter({ hasText: 'private text' }).click()
  await button(b, 'Reply').click()
  await button(b, 'Disable encryption').click()
  await expect(b.locator('.reply-bar')).toContainText('Encrypted message')
  await expect(
    b.locator('.message-body').getByText('private text'),
  ).toHaveCount(0)
  const openSend = b.waitForRequest((r) => r.url().endsWith('/send'))
  await send(b, 'open reply')
  const openPacket = (await openSend).postDataJSON()
  expect(openPacket.replyTo).toBe(packet.id)
  expect(openPacket.payload).toBe('open reply')
  expect(JSON.stringify(openPacket)).not.toContain('private text')
  await expect(b.locator('.quote-link')).toContainText('Encrypted message')
  await expect(a.getByText('open reply')).toBeVisible()
  await button(b, 'Enable encryption').first().click()
  await b.reload()
  await b.getByText('alice' + id).click()
  await expect(
    b.locator('.message-body').getByText('private text'),
  ).toBeVisible()
  // Link another browser context. Feed the QR rendered by the receiving
  // browser to the real scanner via a camera stream backed by a canvas.
  const other = await browser.newPage({
    locale: 'en-US',
    viewport: { width: 390, height: 844 },
  })
  await login(other, 'bob' + id)
  await button(other, 'Profile').click()
  await button(other, 'Receive keys').click()
  const image = await other.locator('img.qr').getAttribute('src')
  await button(b, 'Back').click()
  await button(b, 'Profile').click()
  await b.bringToFront()
  await b.evaluate(async (src) => {
    const img = new Image()
    img.src = src!
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    navigator.mediaDevices.getUserMedia = async () => {
      const stream = canvas.captureStream(5)
      const timer = window.setInterval(() => {
        if (!stream.active) window.clearInterval(timer)
        else canvas.getContext('2d')!.drawImage(img, 0, 0)
      }, 100)
      return stream
    }
  }, image)
  await button(b, 'Scan QR code').click()
  await expect(button(other, 'Share public key')).toBeVisible({ timeout: 8000 })
  await button(other, 'Close').click()
  await other.getByText('alice' + id).click()
  await expect(other.getByText('Encrypted message').first()).toBeVisible()
  await button(other, 'Enable encryption').first().click()
  await expect(
    other.locator('.message-body').getByText('private text'),
  ).toBeVisible()
  await b
    .getByTitle('Sign out device')
    .filter({ hasNotText: 'Sign out' })
    .first()
    .click()
  await expect(other.getByPlaceholder('Local test account')).toBeVisible()
  await other.close()
  await button(b, 'Close').click()
  await b.getByText('alice' + id).click()
  await expect(
    b.locator('.message-body').getByText('private text'),
  ).toBeVisible()
  // The same browser remembers a secure chat after authentication expires.
  await b.context().clearCookies({ name: 'irida' })
  await b.reload()
  await b.getByPlaceholder('Local test account').fill('bob' + id)
  await button(b, 'Send').click()
  await b.getByText('alice' + id).click()
  await expect(button(b, 'Disable encryption')).toBeVisible()
  await expect(
    b.locator('.message-body').getByText('private text'),
  ).toBeVisible()
  // Importing a replacement key must keep an already secure chat encrypted.
  await button(b, 'Back').click()
  await button(b, 'Profile').click()
  const original = await b.locator('dialog code').innerText()
  await button(b, 'Rotate keys').click()
  await expect(b.locator('dialog code')).not.toHaveText(original)
  const replacement = await qr(b, 1)
  await button(b, 'Close').click()
  await b.getByText('alice' + id).click()
  await a.getByRole('button', { name: /Key changed/ }).click()
  await a.getByPlaceholder('Paste a public key').fill(replacement)
  await button(a, 'Import public key').click()
  await expect(a.locator('dialog')).toHaveCount(0)
  await expect(button(a, 'Disable encryption')).toBeVisible()
  await send(a, 'after rotation')
  await expect(b.getByText('after rotation')).toBeVisible()
  await expect(
    b.locator('.message-body').getByText('private text'),
  ).toBeVisible()
  await a.locator('.message-body').getByText('private text').click()
  await button(a, 'Delete for everyone').click()
  await expect(b.getByText('private text')).toHaveCount(0)
  await expect(b.getByText('Original message unavailable')).toHaveCount(2)
  const longMessage = 'Line of encrypted text\n'.repeat(40) + 'End'
  await send(a, longMessage.replaceAll('\n', ' '))
  await expect(b.locator('.message-body').last()).toContainText('End')
  await expect
    .poll(() =>
      b
        .locator('.log')
        .evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight),
    )
    .toBeLessThan(2)
  await b.close()
})
test('desktop Enter keeps focus between messages and Shift+Enter adds a line', async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const peer = await browser.newPage({ locale: 'en-US' })
  const id = Date.now()
  await login(peer, 'peer' + id)
  await button(peer, 'Profile').click()
  const link = await qr(peer, 0)
  await peer.close()
  await login(page, 'sender' + id)
  await page.goto(link)
  await page.locator('dialog .primary').click()
  const input = page.getByPlaceholder('Message', { exact: true })
  await input.fill('First')
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(
    '**/chat/*/send',
    async (route) => {
      await gate
      await route.continue()
    },
    { times: 1 },
  )
  await page.keyboard.press('Enter')
  try {
    await expect(button(page, 'Send')).toBeDisabled()
    await expect(input).toBeEnabled()
    await expect(input).toBeFocused()
  } finally {
    release()
  }
  await expect(page.getByText('First', { exact: true })).toBeVisible()
  await expect(input).toBeFocused()
  await expect(input).toBeEditable()
  await page.keyboard.insertText('Second')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.insertText('line')
  await expect(input).toHaveValue('Second\nline')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Second line', { exact: true })).toBeVisible()
  await expect(input).toBeFocused()
  await expect(input).toHaveValue('')
})
test('RTL', async ({ browser }) => {
  const p = await browser.newPage({ locale: 'he-IL' })
  await p.goto('/')
  await expect(p.locator('html')).toHaveAttribute('dir', 'rtl')
  await p.close()
})

test('Russian UI and fallback', async ({ browser }) => {
  for (const [locale, language] of [
    ['ru-RU', 'ru'],
    ['de-DE', 'en'],
  ]) {
    const p = await browser.newPage({ locale })
    await p.goto('/')
    await expect(p.locator('html')).toHaveAttribute('lang', language)
    await p.close()
  }
})

test('OAuth requests a bound authorization code and refuses invalid state', async ({
  request,
  baseURL,
}) => {
  const response = await request.get('/api/login', { maxRedirects: 0 })
  expect(response.status()).toBe(302)
  const url = new URL(response.headers().location)
  expect(url.origin).toBe('https://accounts.google.com')
  expect(url.searchParams.get('redirect_uri')).toBe(baseURL + '/api/callback')
  expect(url.searchParams.get('code_challenge_method')).toBe('S256')
  expect(url.searchParams.get('code_challenge')).toMatch(/^[\w-]{43}$/)
  expect(url.searchParams.has('client_secret')).toBe(false)
  const rejected = await request.get('/api/callback?code=fake&state=wrong')
  expect(rejected.status()).toBe(403)
  expect((await request.get('/api/me')).status()).toBe(401)
})

test('replies can be cancelled, jump to old messages and respect local deletion', async ({
  page,
  browser,
}) => {
  const peer = await browser.newPage({
    locale: 'en-US',
    viewport: { width: 390, height: 844 },
  })
  const id = Date.now()
  await login(peer, 'peer' + id)
  await button(peer, 'Profile').click()
  const link = await qr(peer, 0)
  await button(peer, 'Close').click()
  await login(page, 'sender' + id)
  await page.goto(link)
  await page.locator('dialog .primary').click()
  const request = page.waitForRequest((r) => r.url().endsWith('/send'))
  await send(page, 'First question')
  const first = await request
  await peer.getByText('sender' + id).click()
  await peer.getByText('First question').click()
  await button(peer, 'Reply').click()
  const input = peer.getByPlaceholder('Message', { exact: true })
  await expect(input).toBeFocused()
  await input.fill('My answer')
  await button(peer, 'Cancel reply').click()
  await expect(input).toHaveValue('My answer')
  await expect(peer.locator('.reply-bar')).toHaveCount(0)
  await peer.getByText('First question').click()
  await button(peer, 'Reply').click()
  await peer.keyboard.press('Enter')
  await expect(page.locator('.quote-link')).toContainText('First question')
  await expect(page.locator('.quote-link')).toContainText('You')
  await expect(peer.locator('.quote-link')).toContainText('sender' + id)
  await peer
    .locator('.message-body')
    .filter({ hasText: 'First question' })
    .click()
  await button(peer, 'Delete for me').click()
  await expect(peer.getByText('Original message unavailable')).toBeVisible()
  await expect(peer.getByText('First question')).toHaveCount(0)
  await expect(page.locator('.quote-link')).toContainText('First question')
  await peer.goto('about:blank')
  const payload = first.postDataJSON()
  const target = first.url()
  // Populate a complete page so the original is outside the initial history.
  await page.goto('about:blank')
  for (let i = 0; i < 40; i++) {
    const res = await page.request.post(target, {
      headers: { Origin: new URL(target).origin },
      data: { ...payload, id: crypto.randomUUID(), payload: 'filler ' + i },
    })
    expect(res.status()).toBe(200)
  }
  const res = await page.request.post(target, {
    headers: { Origin: new URL(target).origin },
    data: {
      ...payload,
      id: crypto.randomUUID(),
      replyTo: payload.id,
      payload: 'Later response',
    },
  })
  expect(res.status()).toBe(200)
  await page.goto('/')
  await page.getByText('peer' + id).click()
  await expect(page.getByText('Later response')).toBeVisible()
  await expect(
    page.locator('.message-body').filter({ hasText: 'First question' }),
  ).toHaveCount(0)
  await page.locator('.quote-link').click()
  await expect(
    page.locator('.message-body').filter({ hasText: 'First question' }),
  ).toBeInViewport()
  await button(page, 'Latest messages').click()
  await expect(page.getByText('Later response')).toBeInViewport()
  await peer.goto('/')
  await peer.getByText('sender' + id).click()
  await page.locator('.quote-link').click()
  await expect(button(page, 'Latest messages')).toBeVisible()
  await send(peer, 'New while looking at the original')
  await expect(
    page.getByText('New while looking at the original'),
  ).toBeInViewport()
  await expect(button(page, 'Latest messages')).toHaveCount(0)
  const log = page.locator('.log')
  await log.evaluate((el) => (el.scrollTop = 0))
  await expect(
    page.getByText('New while looking at the original'),
  ).not.toBeInViewport()
  await send(peer, 'New while scrolled up')
  await expect(page.getByText('New while scrolled up')).toBeInViewport()
  await expect
    .poll(() =>
      log.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight),
    )
    .toBeLessThan(2)
  await peer.close()
})
