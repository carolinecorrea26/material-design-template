import { analyticsProperties, analyticsTagId } from '../../src/domain/analytics.ts';
import { readAnalyticsTags } from '../requirement-source.mjs';

export function checkAnalytics({ root, fail }) {
  const analyticsFile = `${root}/global/analytics/events/`;
  const analyticsTags = readAnalyticsTags(root);
  const analyticsIds = new Set();
  for (const tag of analyticsTags) {
    if (tag.id !== analyticsTagId(tag.pageId, tag.kind, tag.elementKey) || analyticsIds.has(tag.id)
      || !Array.isArray(tag.events) || !tag.events.length || new Set(tag.events).size !== tag.events.length
      || tag.events.some(event => !['view', 'activate', 'change', 'submit', 'validation-failed', 'open', 'close'].includes(event))
      || !['local-hook', 'proposed'].includes(tag.status)
      || JSON.stringify(tag.permittedProperties) !== JSON.stringify(analyticsProperties)) {
      fail(analyticsFile, `invalid event specification ${tag.id}`);
    }
    analyticsIds.add(tag.id);
  }
}
