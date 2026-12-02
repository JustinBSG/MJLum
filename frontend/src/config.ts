export type PublicConfig = {
  url: string;
  anonKey: string;
};

export function publicConfig(input: { url: string; anonKey: string; serviceRoleKey?: string }): PublicConfig {
  if (input.serviceRoleKey !== undefined) {
    throw new Error('The browser must not receive the service-role key.');
  }
  if (input.url.trim() === '' || input.anonKey.trim() === '') {
    throw new Error('The public site needs the Supabase URL and the public anon key.');
  }
  return { url: input.url.replace(/\/$/, ''), anonKey: input.anonKey };
}
