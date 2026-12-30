import { DateTimePickerAndroid } from '@react-native-community/datetimepicker'
import { useState, type ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { LONG_LIST, missingFields, pickedDate, pickedTime, pickerStart, readableDate, type FormField } from '../data/form-fields'
import type { ActionFields } from '../platform/run-action'
import { Body, Button, Choices, Field } from './controls'
import { LongChoice } from './long-choice'
import { usePalette } from './theme'

type Run = (action: (form: FormData) => Promise<unknown>, fields: ActionFields) => Promise<string | null>

/**
 * A form for one of the website's actions. Only what the person typed is held here, so a field they have not touched
 * keeps following the saved record while a sync comes in. Give it a `key` when it moves to another record.
 */
export function Form({ fields, hidden = {}, action, submit, run, busy, onSaved }: {
  fields: readonly FormField[]; hidden?: ActionFields; action: (form: FormData) => Promise<unknown>; submit: string; run: Run; busy: boolean; onSaved?: (path: string) => void
}) {
  const [typed, setTyped] = useState<Record<string, string | string[]>>({})
  const values = Object.fromEntries(fields.map((field) => [field.name, typed[field.name] ?? field.value ?? (field.kind === 'many' ? [] : '')]))
  const missing = missingFields(fields, values)

  async function save() {
    const numbers = Object.fromEntries(fields.filter(({ kind }) => kind === 'number').map(({ name }) => [name, String(values[name]).trim().replace(',', '.')]))
    const path = await run(action, { ...values, ...numbers, ...hidden })
    if (path === null) return
    setTyped({})
    onSaved?.(path)
  }

  return (
    <View style={{ gap: 16 }}>
      {fields.map((field) => <Input key={field.name} field={field} value={values[field.name]} onChange={(value) => setTyped((now) => ({ ...now, [field.name]: value }))} />)}
      <Button label={busy ? 'Saving…' : submit} disabled={busy || missing.length > 0} onPress={() => void save()} />
      {missing.length > 0 && Object.keys(typed).length > 0 ? <Body muted>Still needed: {missing.join(', ')}</Body> : null}
    </View>
  )
}

function Input({ field, value, onChange }: { field: FormField; value: string | string[]; onChange: (value: string | string[]) => void }) {
  const { kind = 'text', label, hint, max, placeholder, options = [] } = field
  const text = typeof value === 'string' ? value : ''
  const input = kind === 'choice' && options.length > LONG_LIST ? <LongChoice label={label} options={options} value={text} onChange={onChange} /> : kind === 'choice' ?<Choices label={label} options={options} value={[text]} onChange={([chosen]) => onChange(chosen)} />
    : kind === 'many' ? <Choices many label={label} options={options} value={typeof value === 'string' ? [value] : value} onChange={onChange} />
      : kind === 'date' || kind === 'time' ? <Picker label={label} kind={kind} value={text} required={field.required} onChange={onChange} />
        : <Field label={label} value={text} onChangeText={onChange} maxLength={max} placeholder={placeholder} multiline={kind === 'long'}
            keyboardType={kind === 'number' ? 'decimal-pad' : kind === 'link' ? 'url' : 'default'} autoCapitalize={kind === 'link' ? 'none' : 'sentences'} autoCorrect={kind !== 'link'} />
  return hint ? <View style={{ gap: 4 }}>{input}<Body muted>{hint}</Body></View> : input
}

/** Android's own date or time picker. The value stays in the website's format: 2026-12-29 or 07:30. */
function Picker({ label, kind, value, required = false, onChange }: { label: string; kind: 'date' | 'time'; value: string; required?: boolean; onChange: (value: string) => void }) {
  const colors = usePalette()
  const shown = value ? (kind === 'date' ? readableDate(value) : value) : 'Not set'
  const open = () => DateTimePickerAndroid.open({
    mode: kind, value: pickerStart(kind, value, new Date()), onValueChange: (_event, date) => onChange(kind === 'date' ? pickedDate(date) : pickedTime(date)),
  })
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600' }}>{label}</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${shown}`} onPress={open}
          style={{ flex: 1, minHeight: 48, justifyContent: 'center', borderWidth: 2, borderRadius: 4, borderColor: colors.text, backgroundColor: colors.card, paddingHorizontal: 12 }}>
          <Text style={{ color: value ? colors.text : colors.muted, fontSize: 16 }}>{shown}</Text>
        </Pressable>
        {value && !required ? <Button plain label="Clear" onPress={() => onChange('')} /> : null}
      </View>
    </View>
  )
}

/** Shows its content once opened, like the website's "Add" panels. */
export function Fold({ label, children, plain = true }: { label: string; children: ReactNode; plain?: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <View style={{ gap: 16 }}>
      <Button plain={plain || open} label={open ? `Close: ${label}` : label} onPress={() => setOpen(!open)} />
      {open ? children : null}
    </View>
  )
}
