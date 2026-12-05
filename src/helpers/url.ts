import { MaybeRef, unref } from 'vue';

export function isValidUrl(input: MaybeRef<string | null>): boolean {
  const value = unref(input);
  if (!value) return false;

  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol);
  } catch {
    return false;
  }
}

export function getYouTubeTimestamp(input: string): number | undefined {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return undefined;
  }
  const { hostname, protocol, searchParams } = url;
  if (!/^https?:$/.test(protocol) || !/^(?:youtu\.be|(?:[\w-]+\.)*youtube\.com)$/.test(hostname)) {
    return undefined;
  }

  const timestamp = searchParams.get('t') ?? searchParams.get('start');
  if (!timestamp) return undefined;
  const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(timestamp);
  const seconds = parts
    ? Number(parts[1] ?? 0) * 3600 + Number(parts[2] ?? 0) * 60 + Number(parts[3] ?? 0)
    : /^\d+$/.test(timestamp) ? Number(timestamp) : 0;
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : undefined;
}
