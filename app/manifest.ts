import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'LifeOS',
    short_name: 'LifeOS',
    description: 'Tasks, habits, plans, goals and notes in one private place.',
    id: '/',
    start_url: '/',
    display: 'standalone',
    background_color: '#eef1ea',
    theme_color: '#eef1ea',
    icons: [
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
      { src: '/apple-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  }
}
