// Reminders are set on the phone itself, so they work offline and nothing is sent to a notification service.
import * as Notifications from 'expo-notifications'
import * as SecureStore from 'expo-secure-store'
import type { Reminder } from '../data/reminders'

const CHOICE = 'lifeos.reminders'
const CHANNEL = 'reminders'
let planned: string | null = null
let queue: Promise<void> = Promise.resolve()

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }) })

export const remindersOn = async (): Promise<boolean> => (await SecureStore.getItemAsync(CHOICE)) === 'on'

/** Asks Android for permission. False when the person said no. */
export async function turnOnReminders(): Promise<boolean> {
  // Android 13 only asks once the app has a channel.
  await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Tasks and habits', importance: Notifications.AndroidImportance.DEFAULT })
  if (!(await Notifications.requestPermissionsAsync()).granted) return false
  await SecureStore.setItemAsync(CHOICE, 'on')
  return true
}

/** Without this permission Android decides when to show a reminder, up to an hour after its time. */
export const remindersOnTime = async (): Promise<boolean> => (await Notifications.getExactAlarmPermissionsAsync()).granted

/** Opens Android's own page for that permission, and answers once the person is back. */
export const askForOnTime = async (): Promise<boolean> => (await Notifications.requestExactAlarmPermissionsAsync()).granted

/** Also used when signing out, so the next person never sees these titles. */
export async function turnOffReminders(): Promise<void> {
  await SecureStore.deleteItemAsync(CHOICE)
  await setReminders([])
}

/** Replaces every reminder. One at a time, or two overlapping calls would set the same ones twice. */
export function setReminders(reminders: readonly Reminder[]): Promise<void> {
  const work = queue.then(async () => {
    // Reminders that are already set keep their old timing, so a change of that permission sets them again.
    const next = JSON.stringify([await remindersOnTime(), reminders])
    if (next === planned) return
    planned = null
    await Notifications.cancelAllScheduledNotificationsAsync()
    for (const { id, title, body, at, page } of reminders) {
      await Notifications.scheduleNotificationAsync({
        identifier: id, content: { title, body, data: { page } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
      })
    }
    planned = next
  })
  queue = work.catch(() => undefined)
  return work
}
