import type { SupabaseClient } from '@supabase/supabase-js'
import { useRouter } from 'expo-router'
import { useCallback, useDeferredValue, useState } from 'react'
import { View } from 'react-native'
import { MOBILE_LINKS, MOBILE_MORE_GROUPS } from '@/components/layout/nav-links'
import { buildSections, cleanSearchText, failedSourcesMessage } from '@/features/search/search-domain'
import { READY } from '../data/ready'
import { search } from '../data/search'
import { Body, Field, Heading, LinkRow, Notice } from '../ui/controls'
import { Page } from '../ui/page'
import { useSection } from '../ui/use-section'

const PAGES = [...MOBILE_LINKS, ...MOBILE_MORE_GROUPS.flatMap(({ links }) => links)].filter(({ href }) => READY.includes(href))

export default function Search() {
  const router = useRouter()
  const [text, setText] = useState('')
  const query = useDeferredValue(cleanSearchText(text))
  const load = useCallback((client: SupabaseClient, userId: string) => search(client, userId, query), [query])
  const section = useSection(load)
  // Adding has its own page, so only matches are listed here.
  const found = query ? buildSections(query, PAGES, section.data).filter(({ id }) => id !== 'add') : []
  const failed = section.data ? failedSourcesMessage(section.data) : null
  return (
    <Page title="Search" section={section}>
      <Field label="Search LifeOS" value={text} onChangeText={setText} autoFocus autoCorrect={false} returnKeyType="search" />
      {failed ? <Notice tone="error" text={failed} /> : null}
      {query && section.data?.query === query && found.length === 0 ? <Body muted>Nothing matches “{query}”.</Body> : null}
      {found.map(({ id, label, options, more }) => (
        <View key={id}>
          <Heading>{label}</Heading>
          {options.map((option) => option.kind === 'link' ? <LinkRow key={option.id} title={option.title} detail={option.detail ?? undefined} onPress={() => router.push(option.href as '/more')} /> : null)}
          {more ? <Body muted>More matches. Type more to narrow them.</Body> : null}
        </View>
      ))}
    </Page>
  )
}
