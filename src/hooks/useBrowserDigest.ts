import { useEffect } from 'react';
import { ContactDoc, EventListDoc, HebrewEventDoc } from '../types/calendar';
import { computeAllUpcomingOccurrences, toIsoDateString } from '../lib/hebrewEngine';

async function dispatchBrowserNotification(
  title: string,
  body: string,
  tag: string
): Promise<boolean> {
  // Prefer ServiceWorkerRegistration.showNotification so PWA / Android Chrome displays it cleanly
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          tag,
          icon: './pwa-192x192.png',
          badge: './pwa-192x192.png',
          dir: 'rtl',
          lang: 'he',
        });
        return true;
      }
    } catch {
      // fall back to window.Notification
    }
  }

  try {
    new Notification(title, { body, tag });
    return true;
  } catch {
    return false;
  }
}

export function useBrowserDigest(
  activeList: EventListDoc | null,
  events: HebrewEventDoc[],
  contacts: ContactDoc[]
): void {
  useEffect(() => {
    if (
      !activeList ||
      !activeList.reminderSettings?.browserDigestEnabled ||
      events.length === 0 ||
      typeof Notification === 'undefined' ||
      Notification.permission !== 'granted'
    ) {
      return;
    }

    let cancelled = false;

    const runCheck = async () => {
      if (cancelled) return;
      const todayIso = toIsoDateString();
      const storageKey = 'luach_ivri_notif_' + activeList.id + '_' + todayIso;
      try {
        if (localStorage.getItem(storageKey)) return;
      } catch {
        return;
      }

      const occs = computeAllUpcomingOccurrences(events, activeList, contacts).filter(
        (o) => o.daysFromToday === 0 || o.daysFromToday === 1
      );
      if (occs.length === 0) return;

      const preview = occs
        .slice(0, 3)
        .map((o) => (o.daysFromToday === 0 ? 'היום: ' : 'מחר: ') + o.renderedTitle)
        .join(' · ');
      const more = occs.length > 3 ? ' ועוד ' + (occs.length - 3) : '';

      const sent = await dispatchBrowserNotification(
        'לוח עברי — ' + activeList.name,
        preview + more,
        storageKey
      );
      if (sent && !cancelled) {
        try {
          localStorage.setItem(storageKey, '1');
        } catch {
          // ignore storage quota errors
        }
      }
    };

    void runCheck();

    const intervalId = window.setInterval(() => {
      void runCheck();
    }, 30 * 60 * 1000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void runCheck();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [activeList, events, contacts]);
}
