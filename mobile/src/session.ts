// Connects sign-in, the phone's own data and syncing. The app and the widgets both start here.
import { randomUUID } from 'expo-crypto'
import { Paths } from 'expo-file-system'
import * as SecureStore from 'expo-secure-store'
import { deleteDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite'
import { deleteAccount as deleteOnServer, type DeleteResult } from './auth/delete-account'
import { createNeonAuth, type AppUser, type AuthError } from './auth/neon-auth'
import { config } from './config'
import { createDataClient, ensureProfile } from './data/client'
import { createLocalClient } from './offline/local-client'
import { openSqliteDisk } from './offline/sqlite-disk'
import { Store } from './offline/store'
import { createSync, type SyncResult } from './offline/sync'
import { setClient } from './platform/supabase-server'

const SESSION = 'lifeos.session'
/** Whose data is on this phone. It stays when a session ends, so unsent edits wait for the same person. */
const OWNER = 'lifeos.owner'
/** How the website's exportFileName() begins. */
const EXPORT_PREFIX = 'lifeos-export-'

type Phone = { user: AppUser; database: SQLiteDatabase; store: Store; sync: () => Promise<SyncResult> }

let clockOffset = 0
const send: typeof fetch = async (input, init) => {
  const response = await fetch(input, init).catch((error: unknown) => {
    // The reason only: the address could name records.
    console.warn('A request did not reach the server.', error instanceof Error ? error.name : 'unknown')
    throw error
  })
  const server = Date.parse(response.headers.get('date') ?? '')
  if (!Number.isNaN(server)) clockOffset = server - Date.now()
  return response
}

export const auth = createNeonAuth({
  baseUrl: config.authUrl,
  origin: config.siteOrigin,
  fetch: send,
  store: {
    read: () => SecureStore.getItemAsync(SESSION),
    write: (value) => SecureStore.setItemAsync(SESSION, value),
    clear: () => SecureStore.deleteItemAsync(SESSION),
  },
})
const remote = createDataClient(auth, config.dataUrl, send)

let phone: Phone | null = null
let opening: Promise<Phone> | null = null

const fileFor = (user: AppUser) => `lifeos-${user.id}.db`

async function readOwner(): Promise<AppUser | null> {
  const saved = await SecureStore.getItemAsync(OWNER)
  return saved ? (JSON.parse(saved) as AppUser) : null
}

async function open(user: AppUser): Promise<Phone> {
  const database = await openDatabaseAsync(fileFor(user))
  const store = new Store(await openSqliteDisk({
    exec: (sql) => database.execAsync(sql),
    run: (sql, values) => database.runAsync(sql, values),
    all: (sql) => database.getAllAsync<Record<string, unknown>>(sql, []),
    together: (work) => database.withTransactionAsync(() => work({ run: (sql, values) => database.runAsync(sql, values) })),
  }))
  await store.open()
  setClient(createLocalClient({ store, newId: randomUUID, user: async () => ({ user, error: null }) }))
  const { run } = createSync({ store, remote, newId: randomUUID, clockOffset: () => clockOffset })
  phone = {
    user,
    database,
    store,
    sync: async () => {
      // Never send one person's edits with another person's session.
      const { user: signedIn, error } = await auth.getUser()
      if (error) return { state: error.code === 'no_session' ? 'signed-out' : 'offline' }
      return signedIn?.id === user.id ? run() : { state: 'signed-out' }
    },
  }
  return phone
}

/** The app and a widget can ask at the same moment, so there is only ever one opening. */
function openPhone(user: AppUser): Promise<Phone> {
  if (phone) return Promise.resolve(phone)
  opening ??= open(user).finally(() => { opening = null })
  return opening
}

async function removePhone(user: AppUser): Promise<void> {
  const { database } = await openPhone(user)
  setClient(null)
  phone = null
  await database.closeAsync()
  await deleteDatabaseAsync(fileFor(user))
  // Exports stay here after sharing, because the other app may still be reading them.
  for (const item of Paths.cache.list()) if (item.name.startsWith(EXPORT_PREFIX)) item.delete()
  await SecureStore.deleteItemAsync(OWNER)
}

/** Opens the phone's data. Null when signed out. Works without a connection. */
export async function openSession(): Promise<Phone | null> {
  if ((await SecureStore.getItemAsync(SESSION)) === null) return null
  const owner = await readOwner()
  return owner ? openPhone(owner) : null
}

export type SignInResult = { state: 'done' } | { state: 'failed'; error: AuthError } | { state: 'unsent'; count: number }

/** `discard` agrees to delete another person's unsent edits that are still on this phone. */
export async function signIn(email: string, password: string, { discard = false }: { discard?: boolean } = {}): Promise<SignInResult> {
  const { error } = await auth.signIn(email, password)
  if (error) return { state: 'failed', error }
  // Any problem from here signs out again, so the phone never holds one person's data and another's session.
  const stop = async (result: SignInResult): Promise<SignInResult> => { await auth.signOut(); return result }
  const { user, error: userError } = await auth.getUser()
  if (!user) return stop({ state: 'failed', error: userError ?? { code: 'no_user', message: 'The account could not be read.' } })
  if (!(await ensureProfile(remote, user))) return stop({ state: 'failed', error: { code: 'unavailable', message: 'The profile could not be opened.' } })

  const previous = await readOwner()
  if (previous && previous.id !== user.id) {
    const { store } = await openPhone(previous)
    if (store.edits.length > 0 && !discard) return stop({ state: 'unsent', count: store.edits.length })
    await removePhone(previous)
  }
  await SecureStore.setItemAsync(OWNER, JSON.stringify(user))
  await (await openPhone(user)).sync()
  return { state: 'done' }
}

/** Deletes the account on the server, then this person's data on the phone. Nothing on the phone changes when it fails. */
export async function deleteAccount(password: string): Promise<DeleteResult> {
  const user = await readOwner()
  if (!user) return { deleted: false, message: 'You are not signed in.' }
  const result = await deleteOnServer({ auth, remote, user, password, siteOrigin: config.siteOrigin, fetch: send })
  if (result.deleted) await signOut()
  return result
}

/** Signs out and deletes this person's data from the phone, unsent edits included. */
export async function signOut(): Promise<void> {
  const owner = await readOwner()
  await auth.signOut()
  if (owner) await removePhone(owner)
}
