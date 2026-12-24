import assert from 'node:assert/strict'
import test from 'node:test'
import { siteUrl } from '../lib/site-url.ts'

test('the public address: the configured one, then the production one from Vercel, then this computer', () => {
  const vercel = { VERCEL_PROJECT_PRODUCTION_URL: 'lifeos.example' }
  assert.equal(siteUrl({ NEXT_PUBLIC_SITE_URL: 'https://app.example', ...vercel }), 'https://app.example')
  assert.equal(siteUrl(vercel), 'https://lifeos.example')
  assert.equal(siteUrl({}), 'http://localhost:3000')
})

test('only the origin is used, and an unusable value is skipped instead of breaking every page', () => {
  assert.equal(siteUrl({ NEXT_PUBLIC_SITE_URL: 'https://app.example/' }), 'https://app.example')
  assert.equal(siteUrl({ NEXT_PUBLIC_SITE_URL: 'https://app.example/start?x=1' }), 'https://app.example')
  for (const bad of ['', '  ', 'app.example', 'javascript:alert(1)']) {
    assert.equal(siteUrl({ NEXT_PUBLIC_SITE_URL: bad, VERCEL_PROJECT_PRODUCTION_URL: 'lifeos.example' }), 'https://lifeos.example', bad)
  }
})
