import { Text, View } from 'react-native'
import { formatDateKey } from '@/features/habits/habit-domain'
import { usePalette } from './theme'

/** Bars per week. Screen readers hear every week's value; a week without data is left empty and said so. */
export function WeekBars({ title, weeks, values, format }: { title: string; weeks: readonly string[]; values: ReadonlyArray<number | null>; format: (value: number) => string }) {
  const colors = usePalette()
  const top = Math.max(...values.map((value) => value ?? 0), 0)
  const said = weeks.map((week, index) => `week of ${formatDateKey(week)}: ${values[index] == null ? 'no data' : format(values[index])}`).join(', ')
  const last = values.at(-1)
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${title}. ${said}`} style={{ gap: 6 }}>
      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{title}</Text>
      <View style={{ height: 72, flexDirection: 'row', alignItems: 'flex-end', gap: 6, borderBottomWidth: 2, borderColor: colors.text }}>
        {values.map((value, index) => (
          <View key={weeks[index]} style={{ flex: 1, height: top > 0 && value ? Math.max(4, (value / top) * 68) : 0, backgroundColor: index === values.length - 1 ? colors.primary : colors.muted }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: colors.muted, fontSize: 13 }}>{weeks[0] ? formatDateKey(weeks[0]) : ''}</Text>
        <Text style={{ color: colors.muted, fontSize: 13 }}>This week: {last == null ? 'no data' : format(last)}</Text>
      </View>
    </View>
  )
}
