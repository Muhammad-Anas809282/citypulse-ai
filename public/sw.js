/*
 * Shows push notifications and opens the right screen when one is pressed. Nothing else: no caching and no
 * fetch handler, because a badly cached page would be worse than none.
 */

self.addEventListener('push', (event) => {
  let message = {}
  try {
    message = event.data.json()
  } catch {
    // A push with nothing readable in it still has to show something, or the browser shows its own words.
  }
  const { title = 'CityPulse AI', body = '', url = '/', tag } = message
  event.waitUntil(self.registration.showNotification(title, { body, tag, icon: '/favicon.svg', data: { url } }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const asked = new URL(event.notification.data?.url ?? '/', self.location.origin)
  // Only ever a screen of this site.
  const url = asked.origin === self.location.origin ? asked.href : self.location.origin
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windows) => windows.find((w) => w.url === url)?.focus() ?? self.clients.openWindow(url)),
  )
})
