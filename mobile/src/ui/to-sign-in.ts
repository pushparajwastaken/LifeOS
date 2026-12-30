import type { useRouter } from 'expo-router'

/** Opens sign-in with nothing beneath it, so Back can't return to pages of the account that just left. */
export function toSignIn(router: ReturnType<typeof useRouter>) {
  if (router.canDismiss()) router.dismissAll()
  router.replace('/sign-in')
}
