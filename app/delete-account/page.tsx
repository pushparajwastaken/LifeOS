import type { Metadata } from 'next'
import Link from 'next/link'
import { buttonVariants } from '@/components/ui/button'
import { CONTACT_EMAIL, PublicPage, PublicSection, Text } from '@/features/legal/components/public-page'

export const metadata: Metadata = {
  title: 'Delete your account',
  description: 'How to delete your LifeOS account and everything in it.',
}

type PageProps = { searchParams: Promise<{ done?: string | string[]; calendar?: string | string[] }> }

/** The address given to Google Play. Deleting itself happens in Settings, after signing in. */
export default async function DeleteAccountPage({ searchParams }: PageProps) {
  const { done, calendar } = await searchParams
  if (done === '1') {
    return (
      <PublicPage title="Your account is deleted" intro="Your sign-in and every record you had in LifeOS have been removed.">
        <PublicSection id="phone" title="LifeOS on your phone">
          <Text>If the Android app is still signed in, choose Sign out there. That removes the copy kept on the phone.</Text>
        </PublicSection>
        {calendar === '1' ? (
          <PublicSection id="calendar" title="One thing left in your Google account">
            <Text>Google did not confirm that LifeOS lost its access to your calendar. In your Google account, open the list of connected apps and remove LifeOS.</Text>
          </PublicSection>
        ) : null}
      </PublicPage>
    )
  }
  return (
    <PublicPage title="Delete your account" intro="You can delete your LifeOS account yourself, on the website or in the Android app. It happens straight away and cannot be undone.">
      <PublicSection id="website" title="On the website">
        <Text>Sign in, open Settings, and go to “Delete account”. You are asked for your password once more.</Text>
        <Text><Link className={buttonVariants({ size: 'lg' })} href="/settings#delete-account">Open Settings</Link></Text>
      </PublicSection>
      <PublicSection id="app" title="In the Android app">
        <Text>Open More, then Settings, and go to “Delete account”.</Text>
      </PublicSection>
      <PublicSection id="removed" title="What is deleted">
        <Text>Your name, email address and password, and every record: tasks, habits, goals, notes, links, learning, workouts, books, subjects, projects, reviews and the rest. Nothing is kept for later.</Text>
        <Text>The database provider’s backups can still hold a copy for a limited time, until those backups expire. A LifeOS calendar in your Google account stays there until you remove it.</Text>
        <Text>To keep a copy, export your data in Settings first.</Text>
      </PublicSection>
      {CONTACT_EMAIL ? <PublicSection id="help" title="If you cannot sign in"><Text>Write from the address of your account to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.</Text></PublicSection> : null}
    </PublicPage>
  )
}
