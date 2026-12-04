import { publicConfig, type PublicConfig } from '../config.ts';

/** The browser only receives the public URL and anon key. A missing pair means login is not connected yet. */
export function readPublicConfig(env: Record<string, string | undefined> = {
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
}): PublicConfig | null {
  const url = env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
  const anonKey = env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';
  if (url === '' || anonKey === '') return null;
  return publicConfig({ url, anonKey });
}
