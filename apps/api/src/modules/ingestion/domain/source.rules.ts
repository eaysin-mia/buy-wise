export const DEGRADED_FAILURE_THRESHOLD = 3;

export function normalizeSourceDomain(domainOrHost: string): string {
  return domainOrHost
    .trim()
    .toLowerCase()
    .replace(/^www\./, '');
}

export function hostnameMatchesDomain(
  hostname: string,
  sourceDomain: string,
): boolean {
  const host = normalizeSourceDomain(hostname);
  const domain = normalizeSourceDomain(sourceDomain);
  return host === domain || host.endsWith(`.${domain}`);
}
