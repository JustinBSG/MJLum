export type GmIdentity = {
  userId: string;
  email: string;
  name?: string;
};

export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string> },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

/** Ask GoTrue who this access token is. The anon key identifies the project. The service-role key is not used. */
export async function verifyAccessToken(options: {
  url: string;
  anonKey: string;
  accessToken: string;
  fetchImpl?: FetchLike;
}): Promise<GmIdentity | null> {
  const fetchImpl = options.fetchImpl ?? nodeFetch;
  const response = await fetchImpl(`${options.url.replace(/\/$/, '')}/auth/v1/user`, {
    method: 'GET',
    headers: { apikey: options.anonKey, authorization: `Bearer ${options.accessToken}` },
  });
  if (!response.ok) return null;
  const body: unknown = await response.json();
  if (!isRecord(body) || typeof body.id !== 'string' || typeof body.email !== 'string' || body.email.trim() === '') return null;
  const metadata = isRecord(body.user_metadata) ? body.user_metadata : {};
  return { userId: body.id, email: body.email, ...(typeof metadata.mjlum_name === 'string' ? { name: metadata.mjlum_name } : {}) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const nodeFetch: FetchLike = async (url, init) => {
  const fetchImpl = (globalThis as { fetch?: FetchLike }).fetch;
  if (!fetchImpl) throw new Error('This server has no fetch.');
  return fetchImpl(url, init);
};
