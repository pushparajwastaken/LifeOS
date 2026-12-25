import type { Metadata } from 'next'
import { LandingPage } from '@/features/landing/components/landing-page'

export const metadata: Metadata = {
  title: { absolute: 'LifeOS: tasks, habits and plans in one app' },
  description: 'Keep your tasks, habits, plans, goals and notes in one place, and see what to do now.',
  alternates: { canonical: '/' },
}

/** Shown at '/' to signed-out visitors by the proxy (lib/supabase/route-decision.ts). '/welcome' itself redirects to '/'. */
export default function WelcomePage() {
  return <LandingPage />
}
