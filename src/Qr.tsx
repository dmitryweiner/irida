import { useEffect, useRef, useState } from 'react'
import { t } from './i18n'
import { ScanLine } from 'lucide-react'
export function QR({ value }: { value: string }) {
  const [src, set] = useState('')
  useEffect(() => {
    import('qrcode')
      .then((q) =>
        q.toDataURL(value, { scale: 5, margin: 4, errorCorrectionLevel: 'L' }),
      )
      .then(set)
  }, [value])
  return src ? <img className="qr" alt="QR" src={src} /> : null
}
export function Scanner({ onRead }: { onRead: (s: string) => void }) {
  const [active, start] = useState(false)
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    if (!active) return
    let stop = false,
      stream: MediaStream | undefined,
      timer: number
    async function scan() {
      const video = ref.current!
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1920 } },
      })
      if (stop) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      video.srcObject = stream
      await video.play()
      const { default: read } = await import('jsqr')
      const canvas = document.createElement('canvas'),
        ctx = canvas.getContext('2d', { willReadFrequently: true })!
      function tick() {
        if (stop) return
        const w = (canvas.width = video.videoWidth),
          h = (canvas.height = video.videoHeight)
        if (w && h) {
          ctx.drawImage(video, 0, 0)
          const result = read(ctx.getImageData(0, 0, w, h).data, w, h)
          if (result) {
            start(false)
            onRead(result.data)
            return
          }
        }
        timer = window.setTimeout(tick, 250)
      }
      tick()
    }
    scan().catch(() => {
      if (!stop) {
        start(false)
        alert(t('error'))
      }
    })
    return () => {
      stop = true
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [active])
  return (
    <>
      {active && <video muted playsInline ref={ref} />}
      <button onClick={() => start(!active)}>
        <ScanLine />
        {t(active ? 'cancel' : 'scan')}
      </button>
    </>
  )
}
