export async function api<T = unknown>(
  path: string,
  body?: unknown,
): Promise<T> {
  const r = await fetch(
    '/api/' + path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
  )
  if (!r.ok) throw Error(String(r.status))
  return r.json() as Promise<T>
}
export async function share(value: string) {
  if (navigator.share) await navigator.share({ text: value })
  else {
    await navigator.clipboard.writeText(value)
    return true
  }
}
