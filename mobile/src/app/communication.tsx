import { View } from 'react-native'
import { addVideoAction, deleteSpeakingAction, deleteVideoAction, logSpeakingAction, moveVideoAction, updateVideoAction } from '@/features/communication/communication-actions'
import { PRACTICE_TYPE_LABELS, VIDEO_STATUSES, VIDEO_STATUS_LABELS, adjacentStage } from '@/features/communication/communication-domain'
import { formatMinutes } from '@/features/pillars/pillar-domain'
import { moment } from '../data/clock'
import { loadCommunication, newVideoFields, speakingFields, videoFields } from '../data/communication'
import { Body, Button, Heading, Notice } from '../ui/controls'
import { Entry, WebLink } from '../ui/entry'
import { Fold, Form } from '../ui/form'
import { Page } from '../ui/page'
import { useSection } from '../ui/use-section'
import { WeekBars } from '../ui/week-bars'

export default function Communication() {
  const section = useSection(loadCommunication)
  const { data, busy, run } = section
  if (!data) return <Page title="Communication" section={section}>{null}</Page>

  const { sessions, videos, timeZone } = data
  return (
    <Page title="Communication" section={section}>
      {data.hasLoadError ? <Notice tone="error" text="Some records could not be read." /> : null}
      <Body>{formatMinutes(data.thisWeek.minutes)} of practice this week{data.ratingFourWeeks === null ? '' : `, rated ${data.ratingFourWeeks} of 5 lately`}</Body>
      <Fold plain={false} label="Log practice"><Form fields={speakingFields(data.today, data.nowTime)} action={logSpeakingAction} submit="Log practice" run={run} busy={busy} /></Fold>
      {data.minutesSeries.some(Boolean) ? <WeekBars title="Speaking practice" weeks={data.weeks} values={data.minutesSeries} format={formatMinutes} /> : null}

      <View>
        <Heading>Speaking practice</Heading>
        {sessions.length === 0 ? <Body muted>No practice logged yet.</Body> : null}
        {sessions.map((session) => (
          <Entry key={session.id} title={`${PRACTICE_TYPE_LABELS[session.practice_type]}, ${formatMinutes(session.duration_minutes)}`} busy={busy} onDelete={() => void run(deleteSpeakingAction, { sessionId: session.id })}
            detail={[moment(session.practiced_at, timeZone), session.self_evaluation ? `${session.self_evaluation} of 5` : null, session.feedback].filter(Boolean).join(', ')}>
            {session.recording_url ? <WebLink label="Open recording" url={session.recording_url} /> : null}
          </Entry>
        ))}
      </View>

      <Heading>Videos</Heading>
      <Fold label="Add a video idea"><Form fields={newVideoFields} action={addVideoAction} submit="Add idea" run={run} busy={busy} /></Fold>
      {videos.length === 0 ? <Body muted>No video ideas yet.</Body> : null}
      {VIDEO_STATUSES.map((status) => {
        const here = videos.filter((video) => video.status === status)
        const back = adjacentStage(status, -1)
        const forward = adjacentStage(status, 1)
        return here.length ? (
          <View key={status}>
            <Body muted>{VIDEO_STATUS_LABELS[status]}</Body>
            {here.map((video) => (
              <Entry key={video.id} title={video.title} busy={busy} onDelete={() => void run(deleteVideoAction, { videoId: video.id })}
                detail={[video.topic, video.duration_seconds ? formatMinutes(Math.round(video.duration_seconds / 60)) : null].filter(Boolean).join(', ')}>
                {forward ? <Button plain label={`Move to ${VIDEO_STATUS_LABELS[forward]}`} disabled={busy} onPress={() => void run(moveVideoAction, { videoId: video.id, direction: 'forward' })} /> : null}
                {back ? <Button plain label={`Back to ${VIDEO_STATUS_LABELS[back]}`} disabled={busy} onPress={() => void run(moveVideoAction, { videoId: video.id, direction: 'back' })} /> : null}
                <WebLink label="Open video" url={video.video_url} />
                <Form fields={videoFields(video)} hidden={{ videoId: video.id }} action={updateVideoAction} submit="Save video" run={run} busy={busy} />
              </Entry>
            ))}
          </View>
        ) : null
      })}
    </Page>
  )
}
