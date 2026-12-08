// Firebase Cloud Messaging service worker — handles a push that arrives
// while no tab is focused. Runs as its own isolated script outside the
// Next.js bundle, so it can't read NEXT_PUBLIC_* env vars or import the
// app's TypeScript config; the values below must be kept in sync by hand
// with src/lib/firebase.ts (none of this is secret — these are public
// client identifiers, not credentials, matching Firebase's own guidance to
// hardcode them here).

// The click handler is registered BEFORE the Firebase scripts load: Firebase
// installs its own `notificationclick` listener, and listeners run in
// registration order, so ours gets to claim the click first and stop Firebase
// from opening a second window.
self.addEventListener("notificationclick", (event) => {
  const data = event.notification.data || {};
  const fcm = data.FCM_MSG || {};
  const target =
    data.url ||
    data.link ||
    (fcm.data && (fcm.data.url || fcm.data.link)) ||
    (fcm.notification && fcm.notification.click_action) ||
    "/";

  event.notification.close();
  // we handled it — don't let Firebase's own listener open another window
  event.stopImmediatePropagation();

  const url = new URL(target, self.location.origin);
  // never navigate off-site because of a message payload
  const destination = url.origin === self.location.origin ? url.href : self.location.origin + "/";

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windows) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        try {
          const focused = await client.focus();
          if ("navigate" in focused && focused.url !== destination) {
            await focused.navigate(destination);
          }
          return;
        } catch {
          // fall through to opening a fresh window
        }
      }
      await self.clients.openWindow(destination);
    })(),
  );
});

importScripts("https://www.gstatic.com/firebasejs/13.0.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/13.0.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyD_jQVGuFeIa5hgdyhPr1rl0PjXDxnJ2xM",
  authDomain: "menu-syria.firebaseapp.com",
  projectId: "menu-syria",
  storageBucket: "menu-syria.firebasestorage.app",
  messagingSenderId: "569427678087",
  appId: "1:569427678087:web:3a36c5129c1125d712b922",
});

const messaging = firebase.messaging();

// A message that carries a `notification` block is displayed by the Firebase
// SDK itself, so showing it again here is what produced duplicates. Only
// data-only messages (no `notification` block) need a manual notification.
messaging.onBackgroundMessage((payload) => {
  if (payload.notification) return;

  const data = payload.data || {};
  const title = data.title || "منيو سوريا";
  self.registration.showNotification(title, {
    body: data.body || "",
    icon: "/notification-icon.png",
    // a repeat delivery of the same notice replaces rather than stacks
    tag: data.notificationId || undefined,
    data: { url: data.url || data.link || "/" },
    dir: "auto",
  });
});
