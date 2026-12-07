export function canonicalSiteKey(key: string): string;
export function isSiteKey(key: string): boolean;
export function formerSiteKeys(key: string): string[];
export function siteKeyForLegacyClient(sites: readonly { key: string; legacyClientId: string }[], alias: string | null): string | undefined;
export function normalizeSiteReferences<T>(value: T, field?: string, options?: { preservePayloads?: boolean }): T;
