import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { t } from './i18n'

type InstallEvent = Event & {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// The browser may offer installation before login or while the profile is closed.
let pending: InstallEvent | undefined
let installed = !!(navigator as Navigator & { standalone?: boolean }).standalone
const standalone = matchMedia('(display-mode: standalone)')

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  pending = event as InstallEvent
  installed = false
})
window.addEventListener('appinstalled', () => {
  pending = undefined
  installed = true
})

function instructions() {
  const ua = navigator.userAgent
  if (
    /iPhone|iPad|iPod/.test(ua) ||
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  )
    return t('installIOS')
  if (/Android/.test(ua)) return t('installAndroid')
  if (/Macintosh/.test(ua) && /Version\/.*Safari/.test(ua))
    return t('installMac')
  return t('installDesktop')
}

export function Install() {
  const [hidden, setHidden] = useState(installed || standalone.matches)
  const [help, setHelp] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const sync = () => setHidden(installed || standalone.matches)
    window.addEventListener('appinstalled', sync)
    window.addEventListener('beforeinstallprompt', sync)
    standalone.addEventListener('change', sync)
    return () => {
      window.removeEventListener('appinstalled', sync)
      window.removeEventListener('beforeinstallprompt', sync)
      standalone.removeEventListener('change', sync)
    }
  }, [])

  async function install() {
    const event = pending
    if (!event) {
      setHelp(!help)
      return
    }
    pending = undefined
    setHelp(false)
    setBusy(true)
    try {
      await event.prompt()
      if ((await event.userChoice).outcome === 'accepted') {
        installed = true
        setHidden(true)
      }
    } catch {
      setHelp(true)
    } finally {
      setBusy(false)
    }
  }

  if (hidden) return null
  return (
    <>
      <button
        type="button"
        className="install"
        onClick={install}
        disabled={busy}
      >
        <Download />
        {t('install')}
      </button>
      {help && (
        <p className="install-help" role="status">
          {instructions()}
        </p>
      )}
    </>
  )
}
