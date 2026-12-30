// The website's services and actions run unchanged in the app. These are the only modules they need replaced.
// Used by metro.config.js and by the tests.
exports.STAND_INS = {
  'server-only': 'src/platform/empty.ts',
  'next/cache': 'src/platform/next-cache.ts',
  'next/navigation': 'src/platform/next-navigation.ts',
  '@/lib/supabase/server': 'src/platform/supabase-server.ts',
}
