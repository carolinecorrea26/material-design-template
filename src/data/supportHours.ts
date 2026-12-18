const weekdays = ['su', 'm', 't', 'w', 'th', 'f', 'sa'];
const days = 'su(?:n(?:day)?)?|m(?:on(?:day)?)?|t(?:ue(?:sday)?)?|w(?:ed(?:nesday)?)?|th(?:u(?:rsday)?)?|f(?:ri(?:day)?)?|sa(?:t(?:urday)?)?';
const windowPattern = new RegExp(`^(${days})(?:\\s*-\\s*(${days}))?\\s*,?\\s*(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)\\s*-\\s*(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)$`, 'i');
const timeZones: Record<string, string> = {
  ET: 'America/New_York', EST: 'America/New_York', EDT: 'America/New_York',
  CT: 'America/Chicago', CST: 'America/Chicago', CDT: 'America/Chicago',
  MT: 'America/Denver', MST: 'America/Denver', MDT: 'America/Denver',
  PT: 'America/Los_Angeles', PST: 'America/Los_Angeles', PDT: 'America/Los_Angeles',
};

function dayIndex(day: string) {
  const lower = day.toLowerCase();
  return weekdays.indexOf(lower.startsWith('th') || lower.startsWith('sa') || lower.startsWith('su') ? lower.slice(0, 2) : lower[0]);
}

function minutes(hour: string, minute: string | undefined, period: string) {
  const h = Number(hour);
  const m = Number(minute ?? '0');
  if (h < 1 || h > 12 || m > 59) return NaN;
  return (h % 12 + (period.toLowerCase() === 'pm' ? 12 : 0)) * 60 + m;
}

/** Interpret the published weekly support hours in the corresponding local time zone. */
export function supportAvailability(hours: string, now: Date): 'open' | 'closed' | undefined {
  const match = hours.trim().replace(/[–—]/g, '-').match(/^(.*?)\s*,?\s+([A-Z]{2,3})$/i);
  const timeZone = match && timeZones[match[2].toUpperCase()];
  if (!match || !timeZone) return;

  const parts = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(now);
  const day = dayIndex(parts.find(part => part.type === 'weekday')!.value);
  const current = Number(parts.find(part => part.type === 'hour')!.value) * 60 + Number(parts.find(part => part.type === 'minute')!.value);
  let open = false;
  for (const window of match[1].split(/,\s*(?=[a-z])/i)) {
    const schedule = window.trim().match(windowPattern);
    if (!schedule) return;
    const [, first, last, startHour, startMin, startPeriod, endHour, endMin, endPeriod] = schedule;
    const firstDay = dayIndex(first);
    const lastDay = last ? dayIndex(last) : firstDay;
    const start = minutes(startHour, startMin, startPeriod);
    const end = minutes(endHour, endMin, endPeriod);
    if (!(end > start) || lastDay < firstDay) return;
    open ||= day >= firstDay && day <= lastDay && current >= start && current < end;
  }
  return open ? 'open' : 'closed';
}
