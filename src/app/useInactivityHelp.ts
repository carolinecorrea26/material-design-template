import { useEffect, useState } from 'react';

const activityEvents = ['pointerdown', 'keydown', 'input', 'scroll'] as const;

/** A Site can offer help once per tab, independent of the application deadline. */
export default function useInactivityHelp(siteId: string, delayMinutes?: number | null) {
  const [offer, setOffer] = useState<{ siteId: string; open: boolean }>();
  const shownKey = `inactivity-help:shown:${siteId}`;
  const dismissed = offer?.siteId === siteId && !offer.open;
  const enabled = delayMinutes != null && delayMinutes > 0 && !dismissed;

  useEffect(() => {
    if (!enabled) return;
    if (sessionStorage.getItem(shownKey) === 'true') return;
    let timer: number | undefined;
    const stopWaiting = () => {
      window.clearTimeout(timer);
      activityEvents.forEach(event => window.removeEventListener(event, onActivity, true));
      document.removeEventListener('visibilitychange', onActivity);
    };
    const onActivity = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      timer = window.setTimeout(() => {
        if (document.hidden) return;
        stopWaiting();
        sessionStorage.setItem(shownKey, 'true');
        setOffer({ siteId, open: true });
      }, delayMinutes * 60_000);
    };
    onActivity();
    activityEvents.forEach(event => window.addEventListener(event, onActivity, true));
    document.addEventListener('visibilitychange', onActivity);
    return stopWaiting;
  }, [delayMinutes, enabled, shownKey, siteId]);

  function dismissInactivityHelp() {
    sessionStorage.setItem(shownKey, 'true');
    setOffer({ siteId, open: false });
  }

  return {
    openOnInactivity: enabled && offer?.siteId === siteId && offer.open,
    dismissInactivityHelp,
  };
}
