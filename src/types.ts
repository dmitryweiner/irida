export type Contact = {
  id: string
  name: string
  fingerprint: string | null
  secure: boolean
  peerSecure: boolean
  last: number | null
  unread: number
}
export type Profile = {
  id: string
  name: string
  fingerprint: string | null
  device: string
  contacts: Contact[]
  devices: { label: string; device: string }[]
  push: boolean
  vapid?: string
}
export type Message = {
  seq: number
  id: string
  sender: string
  recipient: string
  created: number
  encrypted: number
  payload: string
  status: number
  replyTo?: string | null
  original?: Message | null
}
