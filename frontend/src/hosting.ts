/** Public build variables for the static site. The service-role key never belongs here. */

const SERVICE_ROLE = /service[_-]?role/i;

export type BuildEnv = Record<string, string | undefined>;

export function cloudflarePublicEnv(
  source: BuildEnv,
  options: { branch: string; productionBranch: string },
): Record<string, string> {
  const prefix = options.branch === options.productionBranch ? 'PROD_' : 'STAGING_';
  const selected: Record<string, string> = {};
  for (const [key, value] of Object.entries(source)) {
    if (!key.startsWith(`${prefix}EXPO_PUBLIC_`)) continue;
    if (value === undefined || value.trim() === '') continue;
    const publicName = key.slice(prefix.length);
    if (SERVICE_ROLE.test(publicName)) {
      throw new Error('The browser must not receive the service-role key.');
    }
    selected[publicName] = value;
  }
  const secrets = serviceRoleValues(source);
  for (const value of Object.values(selected)) {
    if (secrets.has(value)) {
      throw new Error('The browser must not receive the service-role key.');
    }
  }
  return selected;
}

function serviceRoleValues(source: BuildEnv): Set<string> {
  const values = new Set<string>();
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined || value.trim() === '') continue;
    if (SERVICE_ROLE.test(key)) values.add(value);
  }
  return values;
}
