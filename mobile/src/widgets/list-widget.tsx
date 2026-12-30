import { FlexWidget, TextWidget } from 'react-native-android-widget'
import { PALETTES, type Palette } from '../ui/theme'
import { ROW_DP, type ListState, type Row } from './models'

const MESSAGES = { 'signed-out': 'Open LifeOS to sign in.', unavailable: 'This could not be loaded. Tap to open LifeOS.' } as const
/** `page` has no leading slash: lifeos://tasks opens /tasks. */
const opens = (page: string) => ({ clickAction: 'OPEN_URI', clickActionData: { uri: `lifeos://${page}` } }) as const
const both = (draw: (colors: Palette) => React.JSX.Element) => ({ light: draw(PALETTES.light), dark: draw(PALETTES.dark) })

function Line({ row, page, colors }: { row: Row; page: string; colors: Palette }) {
  const tap = row.tick ? { clickAction: row.tick, clickActionData: { id: row.id } } : opens(row.page ?? page)
  const say = [row.tick ? `Mark done: ${row.title}` : row.title, row.box === 'done' ? 'Done' : null, row.detail].filter(Boolean).join(', ')
  return (
    <FlexWidget {...tap} accessibilityLabel={say} style={{ width: 'match_parent', height: ROW_DP, flexDirection: 'row', alignItems: 'center', flexGap: 12 }}>
      {row.box ? (
        <FlexWidget style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderRadius: 4, borderColor: colors.text, backgroundColor: row.box === 'done' ? colors.primary : colors.card }}>
          {row.box === 'done' ? <TextWidget text="✓" allowFontScaling={false} style={{ fontSize: 13, fontWeight: 'bold', color: colors.onPrimary }} /> : null}
        </FlexWidget>
      ) : null}
      <FlexWidget style={{ flex: 1 }}>
        <TextWidget text={row.title} maxLines={1} truncate="END" style={{ fontSize: 15, color: row.alert ? colors.danger : row.box === 'done' ? colors.muted : colors.text }} />
      </FlexWidget>
      {row.detail ? <TextWidget text={row.detail} maxLines={1} style={{ fontSize: 14, color: colors.muted }} /> : null}
    </FlexWidget>
  )
}

export const drawList = (title: string, page: string, state: ListState) => both((colors) => {
  const message = state.kind !== 'ready' ? MESSAGES[state.kind] : state.rows.length === 0 ? state.empty : null
  const heading = state.kind === 'ready' && state.more > 0 ? `${title} · ${state.more} more` : title
  return (
    <FlexWidget {...(state.kind === 'ready' ? opens(page) : { clickAction: 'OPEN_APP' })} accessibilityLabel={message ? `${heading}. ${message}` : `Open ${title}`}
      style={{ width: 'match_parent', height: 'match_parent', padding: 12, borderRadius: 16, backgroundColor: colors.background }}>
      <TextWidget text={heading} style={{ fontSize: 16, fontWeight: 'bold', color: colors.text }} />
      {message ? <TextWidget text={message} style={{ fontSize: 14, color: colors.muted, marginTop: 8 }} /> : null}
      {state.kind === 'ready' ? state.rows.map((row) => <Line key={row.id} row={row} page={page} colors={colors} />) : null}
    </FlexWidget>
  )
})

const ADD = [['Task', 'task', 'Add a task'], ['Note', 'note', 'Add a note'], ['Session', 'session', 'Log a learning session'], ['Link', 'link', 'Save a link']] as const

export const drawQuickAdd = () => both((colors) => (
  <FlexWidget style={{ width: 'match_parent', height: 'match_parent', padding: 8, borderRadius: 16, backgroundColor: colors.background, flexDirection: 'row', alignItems: 'center', flexGap: 8 }}>
    {ADD.map(([label, kind, say]) => (
      <FlexWidget key={kind} {...opens(`add?kind=${kind}`)} accessibilityLabel={say}
        style={{ flex: 1, height: ROW_DP, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderRadius: 8, borderColor: colors.text, backgroundColor: colors.primary }}>
        <TextWidget text={label} maxLines={1} style={{ fontSize: 14, fontWeight: 'bold', color: colors.onPrimary }} />
      </FlexWidget>
    ))}
  </FlexWidget>
))
