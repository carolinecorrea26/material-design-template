import { useEffect, useState } from 'react';

const activityEvents = ['pointerdown', 'keydown', 'input', 'scroll'] as const;

/** A Site can offer help once per tab, independent of the application deadline. */
export default function useInactivityHelp(siteId: string | undefined, delaySeconds?: number | null) {
  const [offer, setOffer] = useState<{ siteId: string; open: boolean }>();
  const shownKey = siteId ? `inactivity-help:shown:${siteId}` : undefined;
  const dismissed = offer?.siteId === siteId && offer?.open === false;
  const enabled = delaySeconds != null && delaySeconds > 0 && !dismissed;

  useEffect(() => {
    if (!enabled || !siteId || !shownKey) return;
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
      }, delaySeconds * 1_000);
    };
    onActivity();
    activityEvents.forEach(event => window.addEventListener(event, onActivity, true));
    document.addEventListener('visibilitychange', onActivity);
    return stopWaiting;
  }, [delaySeconds, enabled, shownKey, siteId]);

  function dismissInactivityHelp() {
    if (!siteId || !shownKey) return;
    sessionStorage.setItem(shownKey, 'true');
    setOffer({ siteId, open: false });
  }

  return {
    openOnInactivity: enabled && offer?.siteId === siteId && offer?.open === true,
    dismissInactivityHelp,
  };
}
