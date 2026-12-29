import Link from 'next/link'
import styles from '@/components/layout/page.module.css'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { SubmitButton } from '@/features/quests/components/submit-button'
import { resolveNotice } from '@/features/quests/quest-notices'
import { updateSharingAction } from '../settings-actions'
import { PUBLIC_NAME_LIMITS } from '../settings-domain'
import type { SharingProfile } from '../settings-service'
import s from './sharing-settings.module.css'

type Props = {
  /** Null before the first save, 'unavailable' when the choices could not be read. */
  profile: SharingProfile | null | 'unavailable'
  notice?: string
}

function SharingForm({ profile }: { profile: SharingProfile | null }) {
  return (
    // The key redraws the fields after a save, so they always show what is stored.
    <form key={JSON.stringify(profile)} action={updateSharingAction} className={styles.editorForm}>
      <Field>
        <FieldLabel htmlFor="sharing-name">Public name</FieldLabel>
        <Input id="sharing-name" name="publicName" defaultValue={profile?.publicName ?? ''} required minLength={PUBLIC_NAME_LIMITS.min} maxLength={PUBLIC_NAME_LIMITS.max} autoComplete="off" aria-describedby="sharing-name-help" />
        <FieldDescription id="sharing-name-help">{PUBLIC_NAME_LIMITS.min} to {PUBLIC_NAME_LIMITS.max} characters. It does not have to be your real name, and nobody else can use the same one.</FieldDescription>
      </Field>

      <fieldset className={styles.choiceGroup}>
        <legend className={s.legend}>What to share</legend>
        <div className={s.choice}>
          <label className={styles.checkLabel}><input type="checkbox" name="onLeaderboard" defaultChecked={profile?.onLeaderboard ?? false} aria-describedby="sharing-board-help" /> Appear on the leaderboard and have a visible profile</label>
          <p id="sharing-board-help" className={s.help}>Everyone signed in to LifeOS can see your public name, your timed focus for today, this week, this month and this year, how it splits into study and work, and your places. Turning this off removes you from the leaderboard and hides your profile at once.</p>
        </div>
        <div className={s.choice}>
          <label className={styles.checkLabel}><input type="checkbox" name="showSubject" defaultChecked={profile?.showSubject ?? false} aria-describedby="sharing-subject-help" /> Let my groups see the subject I am studying</label>
          <p id="sharing-subject-help" className={s.help}>While a study timer is on, members of your groups see the name of its subject. It is never shown on the leaderboard or your profile.</p>
        </div>
      </fieldset>

      <div className={styles.editorFooter}>
        {profile ? <Link className={styles.subtleLink} href={`/people/${profile.profileId}`}>See your profile</Link> : <span />}
        <SubmitButton pendingLabel="Saving…">Save sharing choices</SubmitButton>
      </div>
    </form>
  )
}

export function SharingSettings({ profile, notice }: Props) {
  const message = resolveNotice(notice)
  return (
    <section className={`${styles.panel} ${s.section}`} id="sharing" aria-labelledby="sharing-heading">
      <div className={styles.sectionHeader}><h2 id="sharing-heading">Sharing</h2></div>
      {message ? (
        <p className={`${message.tone === 'error' ? styles.errorNotice : styles.notice} ${s.message}`} role={message.tone === 'error' ? 'alert' : 'status'}>
          {message.text}{notice === 'public-name-taken' ? ' Nothing was saved, including your other choices.' : ''}
        </p>
      ) : null}

      <p className={`${styles.mutedNote} ${s.intro}`}>Everything in LifeOS is private until you share it here or join a group. Your tasks, notes, habits, session notes, project names and email are never shown to other people.</p>
      {profile === 'unavailable'
        ? <p className={styles.errorNotice} role="alert">Your sharing choices could not be loaded, so they can’t be changed right now. The saved ones still apply. Refresh to try again.</p>
        : <SharingForm profile={profile} />}

      <div className={s.groups}>
        <h3 className={styles.subheading}>Groups are separate</h3>
        <p className={styles.mutedNote}>If you join a study group, its members see your public name, whether your timer is running, paused or on a break, whether it is for study or work, your focus time and your place in the group. The leaderboard choice above does not change that. To stop it, leave the group in <Link className={s.inlineLink} href="/groups">Study groups</Link>.</p>
      </div>
    </section>
  )
}
