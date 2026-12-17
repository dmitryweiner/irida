import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const origin = 'https://irida.dmitry-weiner.workers.dev'
const callback = origin + '/api/callback'
const config = JSON.parse(readFileSync('.env.google.json', 'utf8')).web
if (
  !config?.client_id?.endsWith('.apps.googleusercontent.com') ||
  !config.client_secret ||
  !config.redirect_uris?.includes(callback)
) {
  throw new Error(
    'Expected credentials for a Google Web application with redirect URI ' +
      callback,
  )
}

const processResult = spawnSync(
  'wrangler',
  ['secret', 'bulk', '--name', 'irida'],
  {
    input: JSON.stringify({
      GOOGLE_ID: config.client_id,
      GOOGLE_SECRET: config.client_secret,
    }),
    stdio: ['pipe', 'inherit', 'inherit'],
  },
)
if (processResult.status !== 0)
  throw new Error('Cloudflare secret update failed')
for (let attempt = 0; attempt < 10; attempt++) {
  const response = await fetch(origin + '/api/login', { redirect: 'manual' })
  if (response.status === 302) {
    const target = new URL(response.headers.get('location'))
    if (
      target.origin === 'https://accounts.google.com' &&
      target.searchParams.get('client_id') === config.client_id &&
      target.searchParams.get('redirect_uri') === callback &&
      target.searchParams.get('code_challenge_method') === 'S256'
    ) {
      console.log('Google OAuth redirect verified')
      process.exit(0)
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 2000))
}
throw new Error('Check the published OAuth redirect')
