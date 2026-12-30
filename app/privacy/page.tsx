import type { Metadata } from 'next'
import Link from 'next/link'
import { CONTACT_EMAIL, PublicPage, PublicSection, Text } from '@/features/legal/components/public-page'
import { neonEnabled } from '@/lib/neon/session'

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'What LifeOS stores, who processes it, and how to get or delete it.',
}

/** Describe only what the website and the Android app really do. Change this page whenever that changes. */
export default function PrivacyPage() {
  const database = neonEnabled() ? 'Neon' : 'Supabase'
  return (
    <PublicPage title="Privacy policy" intro="This covers the LifeOS website and the LifeOS Android app. Last changed on 29 December 2026.">
      <PublicSection id="stored" title="What LifeOS stores">
        <Text>Your account: your email address, the name you give, your timezone, and your password in a form that cannot be read back.</Text>
        <Text>What you write down: tasks, habits, goals, notes, links, imported bookmarks, learning sessions, books, subjects, projects, reviews, and, if you log them, workouts, runs, sleep, weight and body measurements.</Text>
        <Text>All of it is used for one thing: showing it back to you in LifeOS. It is not sold, not used for ads, and other users cannot see it.</Text>
      </PublicSection>
      <PublicSection id="processors" title="Who processes it for LifeOS">
        <Text>{database} stores the database and handles sign-in, including the emails that confirm an address or reset a password.</Text>
        <Text>Vercel runs the website. It also counts page visits on the website without cookies. The Android app has no visitor counting and no ads.</Text>
        <Text>Google Calendar is used only if you connect it. LifeOS can then use only the calendar it creates itself, not your other calendars. Vercel keeps that permission until you disconnect.</Text>
        <Text>Data travels over encrypted connections. These companies may process it outside your country.</Text>
      </PublicSection>
      <PublicSection id="phone" title="What stays on your phone">
        <Text>The Android app keeps a copy of your records on the phone, so it works offline. Reminders and widgets are made on the phone from that copy. If you turn on reminders or add a widget, titles of tasks, habits and goals can be seen on your lock screen or home screen.</Text>
        <Text>Signing out in the app deletes the copy. Something you share into LifeOS from another app is saved only when you choose Add.</Text>
      </PublicSection>
      <PublicSection id="choices" title="Your choices">
        <Text>Settings has an export of everything you have in LifeOS as one file, and you can correct or delete any record yourself.</Text>
        <Text>Your data is kept until you delete it. <Link href="/delete-account">Deleting your account</Link> removes your sign-in and every record straight away. Copies in the database provider’s backups go when those backups expire.</Text>
        <Text>LifeOS is not meant for children under 13.</Text>
      </PublicSection>
      {CONTACT_EMAIL ? <PublicSection id="contact" title="Questions"><Text>Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</Text></PublicSection> : null}
    </PublicPage>
  )
}
