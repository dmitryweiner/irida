import { test, expect } from '@playwright/test'

test('Irida has a standalone manifest and installable icons', async ({
  page,
  browserName,
}) => {
  await page.goto('/')
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>(
      'link[rel="manifest"]',
    )!
    return (await fetch(link.href)).json() as Promise<{
      icons: { sizes: string; src: string }[]
    }>
  })
  expect(manifest).toMatchObject({
    name: 'Irida',
    start_url: '/',
    display: 'standalone',
    scope: '/',
    id: '/',
  })
  for (const size of [192, 512]) {
    const icon = manifest.icons.find((i) => i.sizes === size + 'x' + size)
    expect(
      await page.evaluate(async (src) => {
        const image = new Image()
        image.src = src
        await image.decode()
        return [image.naturalWidth, image.naturalHeight]
      }, icon!.src),
    ).toEqual([size, size])
  }
  if (browserName === 'chromium') {
    const session = await page.context().newCDPSession(page)
    await session.send('Page.enable')
    const { installabilityErrors } = await session.send(
      'Page.getInstallabilityErrors',
    )
    expect(installabilityErrors).toEqual([])
  }
})

test('install prompt remains available in the profile and is consumed only once', async ({
  page,
}) => {
  await page.goto('/')
  const install = page.getByRole('button', { name: 'Install Irida' })
  await expect(install).toBeVisible()
  await page.getByPlaceholder('Local test account').fill('install' + Date.now())
  await page.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByRole('button', { name: 'Profile' })).toBeVisible()
  await page.evaluate(() => {
    const event = Object.assign(
      new Event('beforeinstallprompt', { cancelable: true }),
      {
        prompt: async () => {
          document.body.dataset.prompt = 'shown'
        },
        userChoice: Promise.resolve({ outcome: 'dismissed' }),
      },
    )
    window.dispatchEvent(event)
  })
  await page.getByRole('button', { name: 'Profile' }).click()
  await install.click()
  await expect(page.locator('body')).toHaveAttribute('data-prompt', 'shown')
  await install.click()
  await expect(page.getByRole('status')).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')))
  await expect(install).toHaveCount(0)
})

test('iPhone shows localized Home Screen steps only in the browser', async ({
  browser,
}) => {
  const page = await browser.newPage({
    locale: 'ru-RU',
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',
  })
  await page.goto('/')
  const install = page.getByRole('button', { name: 'Установить Irida' })
  await install.click()
  await expect(page.getByRole('status')).toContainText('На экран Домой')
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'standalone', { value: true }),
  )
  await page.reload()
  await expect(page.getByRole('heading', { name: 'irida' })).toBeVisible()
  await expect(install).toHaveCount(0)
  await page.close()
})
