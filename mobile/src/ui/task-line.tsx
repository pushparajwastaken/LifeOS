import { Pressable, Text, View } from 'react-native'
import { Button } from './controls'
import { usePalette } from './theme'

/** Something to tick off. Ticking, opening and deleting are separate targets, each at least 48 high. */
export function TaskLine({ title, detail, checked = false, say = { on: 'Reopen', off: 'Mark done' }, busy, onCheck, onOpen, onDelete }: {
  title: string; detail?: string; checked?: boolean; /** What pressing the box does, for screen readers. */ say?: { on: string; off: string }; busy: boolean; onCheck: () => void; onOpen?: () => void; onDelete?: () => void
}) {
  const colors = usePalette()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderColor: colors.rule }}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked, disabled: busy }} accessibilityLabel={`${checked ? say.on : say.off}: ${title}`} disabled={busy} onPress={onCheck}
        style={{ width: 48, minHeight: 56, justifyContent: 'center' }}>
        <View style={{ width: 26, height: 26, borderWidth: 2, borderRadius: 4, borderColor: colors.text, backgroundColor: checked ? colors.primary : colors.card, alignItems: 'center', justifyContent: 'center' }}>
          {checked ? <Text style={{ color: colors.onPrimary, fontWeight: '900', fontSize: 15, lineHeight: 20 }} allowFontScaling={false}>✓</Text> : null}
        </View>
      </Pressable>
      <Pressable accessibilityRole={onOpen ? 'link' : 'text'} disabled={!onOpen} onPress={onOpen} style={({ pressed }) => ({ flex: 1, minHeight: 56, paddingVertical: 8, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
        <Text style={{ color: checked ? colors.muted : colors.text, fontSize: 16, fontWeight: '500' }}>{title}</Text>
        {detail ? <Text style={{ color: colors.muted, fontSize: 14 }}>{detail}</Text> : null}
      </Pressable>
      {onDelete ? <Button plain label="Delete" hint={title} disabled={busy} onPress={onDelete} /> : null}
    </View>
  )
}
