type Env = Record<string, string | undefined>

/** The public address without a trailing slash, for canonical links, the share image and the sitemap. */
export function siteUrl(env: Env = process.env): string {
  const production = env.VERCEL_PROJECT_PRODUCTION_URL
  for (const candidate of [env.NEXT_PUBLIC_SITE_URL, production && `https://${production}`]) {
    if (candidate && /^https?:\/\//.test(candidate) && URL.canParse(candidate)) return new URL(candidate).origin
  }
  return 'http://localhost:3000'
}
