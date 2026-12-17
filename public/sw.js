self.addEventListener('push', (event) =>
  event.waitUntil(
    self.registration.showNotification('Irida', {
      icon: '/mark.svg',
      tag: 'irida',
    }),
  ),
)
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window' })
      .then((list) => list[0]?.focus() || self.clients.openWindow('/')),
  )
})
