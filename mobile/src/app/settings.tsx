import { File, Paths } from 'expo-file-system'
import { shareAsync } from 'expo-sharing'
import { useState } from 'react'
import { exportFileName } from '@/features/settings/settings-domain'
import { updateProfileAction } from '@/features/settings/settings-actions'
import { config } from '../config'
import { moment } from '../data/clock'
import { exportData, loadSettings, phoneZoneOffer, profileFields } from '../data/settings'
import { createClient } from '../platform/supabase-server'
import { Body, Button, Heading, Notice } from '../ui/controls'
import { DeleteAccount } from '../ui/delete-account'
import { WebLink } from '../ui/entry'
import { Form } from '../ui/form'
import { Page } from '../ui/page'
import { ReminderSettings } from '../ui/reminder-settings'
import { useSection } from '../ui/use-section'

export default function Settings() {
  const section = useSection(loadSettings)
  const { data, session, busy, run } = section
  const [exporting, setExporting] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  if (!data || !session) return <Page title="Settings" section={section}>{null}</Page>

  const offer = phoneZoneOffer(data.timeZone)
  async function share() {
    if (exporting || !session) return
    setExporting(true)
    setProblem(null)
    const now = new Date()
    const file = new File(Paths.cache, exportFileName(now))
    try {
      file.create({ overwrite: true })
      file.write(await exportData(await createClient(), session.user, now))
      await shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save your LifeOS data' })
    } catch (error) {
      console.error('The export failed.', error)
      setProblem('Your data could not be exported. Try again.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <Page title="Settings" section={section}>
      <Heading>Name and timezone</Heading>
      <Body muted>It is {moment(new Date().toISOString(), data.timeZone, { weekday: 'long', hour: 'numeric', minute: '2-digit' })} in {data.timeZone.replaceAll('_', ' ')}.</Body>
      {offer ? <Button plain label={offer.label} disabled={busy} onPress={() => void run(updateProfileAction, { displayName: data.displayName, timeZone: offer.zone })} /> : null}
      <Form fields={profileFields(data)} action={updateProfileAction} submit="Save profile" run={run} busy={busy} />

      <Heading>Account</Heading>
      <Body>{session.user.email || 'Email not available'}</Body>
      <WebLink label="Connect Google Calendar on the website" url={`${config.siteOrigin}/settings`} />

      <ReminderSettings />

      <Heading>Your data</Heading>
      <Body muted>One file with every record you have in LifeOS. It is not protected by a password, so choose where it goes with care.</Body>
      {problem ? <Notice tone="error" text={problem} /> : null}
      <Button plain label={exporting ? 'Preparing…' : 'Export everything'} disabled={exporting} onPress={() => void share()} />

      <DeleteAccount />
      <WebLink label="Privacy policy" url={`${config.siteOrigin}/privacy`} />
    </Page>
  )
}
