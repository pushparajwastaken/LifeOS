import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native'
import { usePalette } from './theme'

export function Field({ label, ...input }: { label: string } & TextInputProps) {
  const colors = usePalette()
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={colors.muted} {...input}
        style={[styles.input, { color: colors.text, backgroundColor: colors.card, borderColor: colors.text }]} />
    </View>
  )
}

/** `hint` says what the button acts on, for screen readers, when several buttons share a label. */
export function Button({ label, onPress, disabled = false, plain = false, hint }: { label: string; onPress: () => void; disabled?: boolean; plain?: boolean; hint?: string }) {
  const colors = usePalette()
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={hint ? `${label}: ${hint}` : label}accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, { borderColor: colors.text, backgroundColor: plain ? 'transparent' : colors.primary, opacity: disabled ? 0.5 : pressed ? 0.75 : 1 }]}>
      <Text style={[styles.buttonText, { color: plain ? colors.text : colors.onPrimary }]}>{label}</Text>
    </Pressable>
  )
}

/** A row of options. One can be chosen, or several when `many` is set. */
export function Choices({ label, options, value, onChange, many = false }: {
  label: string; options: ReadonlyArray<{ value: string; label: string }>; value: readonly string[]; onChange: (value: string[]) => void; many?: boolean
}) {
  const colors = usePalette()
  return (
    <View style={styles.field} accessibilityRole={many ? undefined : 'radiogroup'} accessibilityLabel={label}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <View style={styles.options}>
        {options.map((option) => {
          const chosen = value.includes(option.value)
          return (
            <Pressable key={option.value} accessibilityRole={many ? 'checkbox' : 'radio'} accessibilityState={{ checked: chosen }} accessibilityLabel={option.label}
              onPress={() => onChange(!many ? [option.value] : chosen ? value.filter((item) => item !== option.value) : [...value, option.value])}
              style={[styles.option, { borderColor: chosen ? colors.text : colors.rule, backgroundColor: chosen ? colors.primary : colors.card }]}>
              <Text style={{ color: chosen ? colors.onPrimary : colors.text, fontSize: 15, fontWeight: chosen ? '700' : '400' }}>{option.label}</Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

export function Heading({ children }: { children: string }) {
  const colors = usePalette()
  return <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>{children}</Text>
}

export function Body({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  const colors = usePalette()
  return <Text style={{ color: muted ? colors.muted : colors.text, fontSize: 16, lineHeight: 23 }}>{children}</Text>
}

export function ProgressBar({ label, percent }: { label: string; percent: number }) {
  const colors = usePalette()
  const shown = Math.max(0, Math.min(100, Math.round(percent)))
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: shown }}
      style={{ height: 14, borderWidth: 2, borderRadius: 4, borderColor: colors.text, backgroundColor: colors.card }}>
      <View style={{ width: `${shown}%`, height: '100%', backgroundColor: colors.primary }} />
    </View>
  )
}

/** A line that opens another page. */
export function LinkRow({ title, detail, onPress }: { title: string; detail?: string; onPress: () => void }) {
  const colors = usePalette()
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={({ pressed }) => [styles.row, { borderColor: colors.rule, opacity: pressed ? 0.6 : 1 }]}>
      <Text style={{ color: colors.text, fontSize: 16, fontWeight: '600' }}>{title}</Text>
      {detail ? <Text style={{ color: colors.muted, fontSize: 15 }}>{detail}</Text> : null}
    </Pressable>
  )
}

export function Notice({ text, tone = 'info' }: { text: string; tone?: 'info' | 'error' }) {
  const colors = usePalette()
  return <Text accessibilityLiveRegion="polite" accessibilityRole={tone === 'error' ? 'alert' : undefined} style={[styles.notice, { color: tone === 'error' ? colors.danger : colors.text }]}>{text}</Text>
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 15, fontWeight: '600' },
  input: { minHeight: 48, borderWidth: 2, borderRadius: 4, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  button: { minHeight: 48, borderWidth: 2, borderRadius: 4, paddingHorizontal: 16, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '700' },
  notice: { fontSize: 15, lineHeight: 21 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { minHeight: 48, minWidth: 48, borderWidth: 2, borderRadius: 4, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  row: { minHeight: 56, borderBottomWidth: 1, paddingVertical: 10, justifyContent: 'center', gap: 2 },
})
