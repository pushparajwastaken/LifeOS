import { useState, type ReactNode } from 'react'
import { Alert, Linking, Pressable, Text, View } from 'react-native'
import { askToDelete } from './ask'
import { Button } from './controls'
import { usePalette } from './theme'

/** One saved thing in a list. It can open a page (`onPress`) or show more in place (`children`), and be deleted after asking. */
export function Entry({ title, detail, color, busy = false, onPress, onDelete, deleteDetail, children }: {
  title: string; detail?: string | null; color?: string; busy?: boolean; onPress?: () => void; onDelete?: () => void; deleteDetail?: string; children?: ReactNode
}) {
  const colors = usePalette()
  const [open, setOpen] = useState(false)
  const press = onPress ?? (children ? () => setOpen(!open) : undefined)
  return (
    <View style={{ borderBottomWidth: 1, borderColor: colors.rule, paddingBottom: open ? 16 : 0, gap: open ? 12 : 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {color ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: color }} /> : null}
        <Pressable disabled={!press} onPress={press} accessibilityRole={onPress ? 'link' : children ? 'button' : 'text'} accessibilityState={children && !onPress ? { expanded: open } : undefined}
          style={({ pressed }) => ({ flex: 1, minHeight: 56, paddingVertical: 8, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
          <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>{title}</Text>
          {detail ? <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 20 }}>{detail}</Text> : null}
        </Pressable>
        {onDelete ? <Button plain label="Delete" hint={title} disabled={busy} onPress={() => askToDelete(`“${title}”`, onDelete, deleteDetail)} /> : null}
      </View>
      {open ? children : null}
    </View>
  )
}

/** Opens a saved web address in the browser. Anything that isn't one is not offered. */
export function WebLink({ label, url }: { label: string; url: string | null | undefined }) {
  if (!url || !/^https?:\/\//i.test(url)) return null
  return <Button plain label={label} hint="opens your browser" onPress={() => void Linking.openURL(url).catch(() => Alert.alert('This link could not be opened.', url))} />
}
