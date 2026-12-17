import { useEffect, useMemo, useState } from 'react'
import { decrypt, type Vault } from './crypto'
import { t } from './i18n'
import type { Message } from './types'

// Only display a protected reply's reference after verifying its signature.
export function useBody(m: Message, vault?: Vault) {
  const { id, sender, recipient, payload, encrypted, replyTo } = m
  const key = useMemo(
    () => ({ id, sender, recipient, replyTo, payload }),
    [id, sender, recipient, replyTo, payload],
  )
  const [result, setResult] = useState<{
    key: typeof key
    vault: Vault
    text?: string
  }>()

  useEffect(() => {
    if (!encrypted || !vault) {
      setResult(undefined)
      return
    }
    let active = true
    decrypt(vault, m)
      .then((text) => {
        if (active) setResult({ key, vault, text })
      })
      .catch(() => {
        if (active) setResult({ key, vault })
      })
    return () => {
      active = false
    }
  }, [encrypted, key, vault])
  if (!encrypted) return { text: payload, visible: true }
  if (!vault) return { text: t('hidden'), visible: false }
  if (result?.key !== key || result.vault !== vault)
    return { text: '…', visible: false }
  return {
    text: result.text ?? t('unavailable'),
    visible: result.text !== undefined,
  }
}

export function Quote({
  message,
  vault,
  peerName,
  peerId,
}: {
  message: Message
  vault?: Vault
  peerName: string
  peerId: string
}) {
  const { text } = useBody(message, vault)
  return (
    <span className="quote">
      <strong dir="auto">
        {message.sender === peerId ? peerName : t('you')}
      </strong>
      <span dir="auto">{text}</span>
    </span>
  )
}
