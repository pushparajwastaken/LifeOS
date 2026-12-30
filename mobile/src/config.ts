function setting(name: string, value: string | undefined): string {
  if (!value) throw new Error(`${name} is not set. Copy .env.example to .env.local.`)
  return value.replace(/\/$/, '')
}

// Expo replaces each full name while building, so these can't be read in a loop.
export const config = {
  authUrl: setting('EXPO_PUBLIC_NEON_AUTH_URL', process.env.EXPO_PUBLIC_NEON_AUTH_URL),
  dataUrl: setting('EXPO_PUBLIC_NEON_DATA_URL', process.env.EXPO_PUBLIC_NEON_DATA_URL),
  siteOrigin: setting('EXPO_PUBLIC_SITE_ORIGIN', process.env.EXPO_PUBLIC_SITE_ORIGIN),
}
