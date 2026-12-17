import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
const origin = 'https://irida.dmitry-weiner.workers.dev'
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch()
  try {
    const p = await browser.newPage({
      locale: engine === webkit ? 'he-IL' : 'ru-RU',
      viewport: { width: 375, height: 740 },
    })
    await p.goto(origin)
    await p.locator('h1').waitFor({ timeout: 15000 })
    assert.equal(
      await p.locator('html').getAttribute('dir'),
      engine === webkit ? 'rtl' : 'ltr',
    )
    const checks = await p.evaluate(async () => {
      const get = async (path, init) => (await fetch(path, init)).status
      const sw = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, reject) =>
          setTimeout(() => reject(Error('Service worker not ready')), 10000),
        ),
      ])
      return {
        config: await (await fetch('/api/config')).json(),
        me: await get('/api/me'),
        test: await get('/api/test', { method: 'POST' }),
        manifest: await get('/app.webmanifest'),
        icon: await get('/icon-192.png'),
        sw: !!sw.active,
      }
    })
    console.log(engine.name(), checks)
    assert.equal(checks.test, 403)
    assert.equal(checks.me, 401)
    assert.equal(checks.config.local, false)
    assert.equal(checks.sw, true)
    assert.equal(checks.manifest, 200)
    assert.equal(checks.icon, 200)
    if (checks.config.google) await p.locator('a[href="/api/login"]').waitFor()
  } finally {
    await browser.close()
  }
}
