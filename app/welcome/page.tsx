import type { Metadata } from 'next'
import { LandingPage } from '@/features/landing/components/landing-page'
import { StudentLanding } from '@/features/landing/components/student-landing'
import { DEFAULT_LAYOUT } from '@/features/settings/preferences-domain'

// The page shows the app a new account gets, so it changes together with the default layout and never before it.
const students = DEFAULT_LAYOUT === 'students'

const title = students ? 'LifeOS: homework, study timer and exams in one app' : 'LifeOS: tasks, habits and plans in one app'
const description = students
  ? 'Keep your homework, exams and study time in one place, and see what to do first.'
  : 'Keep your tasks, habits, plans, goals and notes in one place, and see what to do now.'
const image = { url: '/share-students.png', width: 1200, height: 630, alt: 'LifeOS: Know what to study next. Homework, study timer and exams in one place.' }

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: '/' },
  // Without this, link previews show app/opengraph-image.png, which has the classic page's headline.
  ...(students ? { openGraph: { title, description, siteName: 'LifeOS', type: 'website', images: [image] }, twitter: { card: 'summary_large_image', title, description, images: [image] } } : {}),
}

/** Shown at '/' to signed-out visitors by the proxy (lib/supabase/route-decision.ts). '/welcome' itself redirects to '/'. */
export default function WelcomePage() {
  return students ? <StudentLanding /> : <LandingPage />
}
