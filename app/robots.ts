import type { MetadataRoute } from 'next'
import { siteUrl } from '@/lib/site-url'

/** Private pages are not listed: they send signed-out visitors to the sign-in page, which asks not to be indexed. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/' }, sitemap: `${siteUrl()}/sitemap.xml` }
}
