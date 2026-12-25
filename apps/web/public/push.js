// Part of the service worker: shows push messages, also when unite is not open.

const words = { en: "Done", de: "Erledigt" };

self.addEventListener("push", (event) => {
  // Browsers withdraw the permission if a message shows nothing, so something always appears.
  let message = { id: "", title: "unite", text: "There is something new in your inbox" };
  try {
    message = { ...message, ...event.data.json() };
  } catch {}
  if ("badge" in message) self.navigator.setAppBadge?.(message.badge).catch(() => {});
  event.waitUntil(
    self.registration.showNotification(message.title, {
      body: message.text,
      // More about the same thing replaces what was there.
      tag: message.id,
      renotify: Boolean(message.id),
      data: { id: message.id },
      // Not every browser shows them.
      actions: message.id ? [{ action: "done", title: words[message.language] ?? words.en }] : [],
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const id = event.notification.data?.id ?? "";
  const page = `/inbox/${id}`;
  if (event.action === "done") {
    const finish = fetch(`/api/inbox/${id}/done`, { method: "POST" });
    // What did not work must not look as if it had.
    const again = () =>
      self.registration.showNotification(event.notification.title, { tag: id, data: { id } });
    event.waitUntil(finish.then(({ ok }) => (ok ? undefined : again()), again));
    return;
  }
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window" });
      // Files that are open in a tab of their own are not the app.
      const open = windows.find(({ url }) => !new URL(url).pathname.startsWith("/api/"));
      if (!open) return self.clients.openWindow(page);
      await open.focus();
      open.postMessage({ page });
    })(),
  );
});

// Browsers replace the address now and then, also while unite is closed.
self.addEventListener("pushsubscriptionchange", (event) => {
  const options = event.oldSubscription?.options;
  if (!options) return;
  event.waitUntil(
    (async () => {
      const { endpoint, keys } = (await self.registration.pushManager.subscribe(options)).toJSON();
      await fetch("/api/push", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "web", endpoint, keys }),
      });
    })(),
  );
});
