import { Stack, usePathname, useRouter } from 'expo-router'
import type { ReactNode } from 'react'
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { MOBILE_LINKS, linkIsActive } from '@/components/layout/nav-links'
import { Button, Notice } from './controls'
import { KeyboardRoom } from './keyboard-room'
import { usePalette } from './theme'
import type { useSection } from './use-section'

/** The website's phone bar, with its "More" sheet as a page. */
const SECTIONS = [...MOBILE_LINKS, { label: 'More', href: '/more' }]

export const changes = (count: number) => (count === 1 ? '1 change' : `${count} changes`)

/** A section's frame: title, messages, sync state, pull to refresh and the bar at the bottom. */
export function Page({ title, section, children }: { title: string; section: Omit<ReturnType<typeof useSection>, 'data'> & { data: unknown }; children: ReactNode }) {
  const colors = usePalette()
  const router = useRouter()
  const { data, notice, offline, unsent, replaced, sync } = section
  return (
    <KeyboardRoom>
      <Stack.Screen options={{ title }} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={false} onRefresh={() => void sync()} />}>
        {notice ? <Notice {...notice} /> : null}
        {offline ? <Notice text={unsent > 0 ? `Offline. ${changes(unsent)} will be sent when you are connected.` : 'Offline. Showing what is on this phone.'} /> : null}
        {replaced > 0 ? <Button plain label={`See ${replaced === 1 ? '1 replaced change' : `${replaced} replaced changes`}`} onPress={() => router.push('/kept')} /> : null}
        {data === null && !notice ? <ActivityIndicator color={colors.text} accessibilityLabel={`Loading ${title}`} /> : null}
        {children}
      </ScrollView>
      <SectionBar />
    </KeyboardRoom>
  )
}

function SectionBar() {
  const colors = usePalette()
  const router = useRouter()
  const pathname = usePathname()
  const { bottom } = useSafeAreaInsets()
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderTopWidth: 2, borderColor: colors.text, backgroundColor: colors.card, paddingBottom: bottom }}>
      {SECTIONS.map(({ label, href }) => {
        const path = href as '/more'
        const inBar = SECTIONS.some((link) => linkIsActive(pathname, link.href))
        const selected = linkIsActive(pathname, href) || (href === '/more' && !inBar)
        return (
          <Pressable key={path} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => {
              if (pathname === path) return
              // Other sections open on top of Home and replace each other, so Back always leads home.
              if (pathname === '/') router.push(path)
              else router.dismissTo(path)
            }}
            style={{ flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.primary : 'transparent' }}>
            {/* A fifth of the screen has no room for more, and the page itself still grows with the phone's text size. */}
            <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ color: selected ? colors.onPrimary : colors.text, fontSize: 15, fontWeight: selected ? '700' : '500' }}>{label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}
