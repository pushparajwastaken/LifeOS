import { useEffect, useState } from 'react'
import { askForOnTime, remindersOn, remindersOnTime, turnOffReminders, turnOnReminders } from '../platform/reminders'
import { refreshOutside } from '../widgets/refresh'
import { Body, Button, Heading, Notice } from './controls'

/** The reminders part of Settings: on or off, and whether Android may hold them back. */
export function ReminderSettings() {
  const [on, setOn] = useState<boolean | null>(null)
  const [onTime, setOnTime] = useState(true)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  useEffect(() => {
    remindersOn().then(setOn, () => setOn(false))
    remindersOnTime().then(setOnTime, () => undefined)
  }, [])

  async function change(work: () => Promise<void>) {
    setBusy(true)
    setProblem(null)
    try {
      await work()
    } catch (error) {
      console.error('The reminders could not be changed.', error)
      setProblem('That could not be changed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  const switchReminders = () => change(async () => {
    if (on) {
      await turnOffReminders()
      setOn(false)
    } else if (await turnOnReminders()) {
      setOn(true)
      await refreshOutside()
    } else setProblem('Android is not letting LifeOS send notifications. Allow them in Android’s settings for LifeOS, then try again.')
  })
  const showOnTime = () => change(async () => {
    setOnTime(await askForOnTime())
    await refreshOutside()
  })

  return (
    <>
      <Heading>Reminders on this phone</Heading>
      <Body muted>At the time a task is due, at 9 in the morning for tasks without a time, and at the time you gave a habit.</Body>
      {problem ? <Notice tone="error" text={problem} /> : null}
      <Button plain label={on ? 'Turn off reminders' : 'Turn on reminders'} disabled={on === null || busy} onPress={() => void switchReminders()} />
      {on && !onTime ? (
        <>
          <Body muted>To save battery, Android may show them up to an hour late. You can let LifeOS show them on time: turn on “Alarms and reminders” on the next page, then come back.</Body>
          <Button plain label="Show reminders on time" disabled={busy} onPress={() => void showOnTime()} />
        </>
      ) : null}
    </>
  )
}
