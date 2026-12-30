import { useState } from 'react'
import { View } from 'react-native'
import { Button, Field } from './controls'

/** Searches when asked to, not on every letter, because a search reads the whole list again. */
export function SearchBox({ label, query, onSearch }: { label: string; query: string; onSearch: (query: string) => void }) {
  const [text, setText] = useState(query)
  return (
    <View style={{ gap: 8 }}>
      <Field label={label} value={text} onChangeText={setText} returnKeyType="search" onSubmitEditing={() => onSearch(text.trim())} autoCorrect={false} maxLength={120} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button plain label="Search" onPress={() => onSearch(text.trim())} />
        {query ? <Button plain label="Clear search" onPress={() => { setText(''); onSearch('') }} /> : null}
      </View>
    </View>
  )
}
