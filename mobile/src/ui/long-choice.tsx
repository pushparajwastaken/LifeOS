import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { matchingOptions, type Option } from '../data/form-fields'
import { Body, Button, Choices, Field } from './controls'
import { usePalette } from './theme'

/** One choice out of many. Closed it shows what is chosen, open it can be searched. */
export function LongChoice({ label, options, value, onChange }: { label: string; options: readonly Option[]; value: string; onChange: (value: string) => void }) {
  const colors = usePalette()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const shown = options.find((option) => option.value === value)?.label ?? 'Not chosen'
  const { found, more } = matchingOptions(options, query)
  const choose = (next: string) => { onChange(next); setOpen(false); setQuery('') }
  if (open) return (
    <View style={{ gap: 12 }}>
      <Field label={`Search: ${label}`} value={query} onChangeText={setQuery} autoCorrect={false} />
      <Choices label={label} options={found} value={[value]} onChange={([next]) => choose(next)} />
      {found.length === 0 ? <Body muted>Nothing matches.</Body> : null}
      {more ? <Body muted>{more} more. Search to narrow the list.</Body> : null}
      <Button plain label="Close list" hint={label} onPress={() => setOpen(false)} />
    </View>
  )
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${shown}`} accessibilityState={{ expanded: false }} onPress={() => setOpen(true)}
        style={{ minHeight: 48, justifyContent: 'center', borderWidth: 2, borderRadius: 4, borderColor: colors.text, backgroundColor: colors.card, paddingHorizontal: 12, paddingVertical: 10 }}>
        <Text style={{ color: value ? colors.text : colors.muted, fontSize: 16 }}>{shown}</Text>
      </Pressable>
    </View>
  )
}
