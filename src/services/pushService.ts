import { apiClient } from '../api/client';

// Push notifications: the browser's permission, the device token and its
// registration with our API. Firebase is loaded only when needed, so it adds
// nothing to the first page load.

const TOKEN_KEY = 'zq_push_token'; // "{userId}:{token}" of what this browser registered
const ASKED_KEY = 'zq_push_asked'; // the permission prompt was shown once
const SW_URL = '/notify-sw.js';

export const isPushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

interface MessagingSetup {
  messaging: import('firebase/messaging').Messaging;
  vapidKey: string;
}

let setupPromise: Promise<MessagingSetup | null> | null = null;

// null when the server has no push setup (the config comes back empty).
const loadMessaging = (): Promise<MessagingSetup | null> => {
  if (!setupPromise) {
    setupPromise = (async () => {
      const { data } = await apiClient.get('/config/notifications');
      if (!data?.apiKey || !data?.vapidKey) return null;
      const [{ initializeApp, getApps }, { getMessaging }] = await Promise.all([import('firebase/app'), import('firebase/messaging')]);
      const app = getApps()[0] ?? initializeApp(data);
      return { messaging: getMessaging(app), vapidKey: data.vapidKey as string };
    })().catch((err) => {
      setupPromise = null;
      throw err;
    });
  }
  return setupPromise;
};

// Gets this browser's token and tells the API about it (only when it is new
// or belongs to another account). Asks for permission only when ask is true,
// and only if it was never asked before: call it from a tap, never on load.
export async function registerPush(userId: string, opts: { ask?: boolean } = {}): Promise<boolean> {
  if (!isPushSupported() || Notification.permission === 'denied') return false;
  if (Notification.permission === 'default') {
    if (!opts.ask) return false;
    localStorage.setItem(ASKED_KEY, '1');
    if ((await Notification.requestPermission()) !== 'granted') return false;
  }

  try {
    const setup = await loadMessaging();
    if (!setup) return false;
    const { getToken, deleteToken } = await import('firebase/messaging');
    const registration = await navigator.serviceWorker.register(SW_URL);
    await navigator.serviceWorker.ready;
    // Another account signed in on this browser without logging out: drop the
    // old token (and its go-live topics at Firebase) and start with a new one.
    const previous = localStorage.getItem(TOKEN_KEY);
    if (previous && !previous.startsWith(`${userId}:`)) {
      await deleteToken(setup.messaging).catch(() => undefined);
      localStorage.removeItem(TOKEN_KEY);
    }
    const token = await getToken(setup.messaging, { vapidKey: setup.vapidKey, serviceWorkerRegistration: registration });
    if (!token) return false;

    const key = `${userId}:${token}`;
    if (localStorage.getItem(TOKEN_KEY) !== key) {
      await apiClient.post('/users/me/devices', { token, device_type: 'web' });
      localStorage.setItem(TOKEN_KEY, key);
    }
    return true;
  } catch (err) {
    console.warn('Push setup failed', err);
    return false;
  }
}

// Asks for permission the first time only (after a follow, a bell tap, ...).
export async function askForPushOnce(userId: string): Promise<void> {
  if (!isPushSupported() || Notification.permission !== 'default' || localStorage.getItem(ASKED_KEY)) return;
  await registerPush(userId, { ask: true });
}

// Stops pushes to this browser (call before logging out, while still signed in).
export async function unregisterPush(): Promise<void> {
  const stored = localStorage.getItem(TOKEN_KEY);
  if (!stored) return;
  localStorage.removeItem(TOKEN_KEY);
  const token = stored.slice(stored.indexOf(':') + 1);
  try {
    await apiClient.delete('/users/me/devices', { token });
  } catch (err) {
    console.warn('Push removal failed', err);
  }
  // Deleting the token also ends its go-live topics at Firebase: this browser
  // must not keep getting the previous account's notifications.
  try {
    const setup = await loadMessaging();
    if (setup) {
      const { deleteToken } = await import('firebase/messaging');
      await deleteToken(setup.messaging);
    }
  } catch (err) {
    console.warn('Push token delete failed', err);
  }
}

// Closes the notifications of chats that were read meanwhile (on this or
// another device): call with the ids of the chats with nothing unread.
export async function closeReadChatNotifications(readRoomIds: Set<string>): Promise<void> {
  if (!isPushSupported() || readRoomIds.size === 0) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    if (!registration) return;
    for (const notification of await registration.getNotifications()) {
      if (notification.tag?.startsWith('dm-') && readRoomIds.has(notification.tag.slice(3))) notification.close();
    }
  } catch (err) {
    console.warn('Closing read notifications failed', err);
  }
}

export interface ForegroundPush {
  title: string;
  body?: string;
  icon?: string;
  image?: string;
  link?: string;
  tag?: string;
}

// Messages that arrive while the site is open and visible (the service worker
// hands them over instead of showing a system notification).
export function onForegroundPush(handler: (message: ForegroundPush) => void): () => void {
  if (!isPushSupported()) return () => {};
  const listener = (event: MessageEvent) => {
    if (event.data?.type === 'push' && event.data.data?.title) handler(event.data.data as ForegroundPush);
  };
  navigator.serviceWorker.addEventListener('message', listener);
  return () => navigator.serviceWorker.removeEventListener('message', listener);
}
