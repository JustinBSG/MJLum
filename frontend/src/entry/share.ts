export const LINK_UNAVAILABLE = '此連結已經不能使用。';

export function sharePath(origin: string, token: string): string {
  return `${origin.replace(/\/$/, '')}/join/${token}`;
}

export function linkUnavailable(status: number, code: string): boolean {
  return status === 404 && code === 'share_unavailable';
}
