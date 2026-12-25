import type { MetadataRoute } from 'next'
import { siteUrl } from '@/lib/site-url'

/** The landing page is the only page search engines should list. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${siteUrl()}/` }]
}
