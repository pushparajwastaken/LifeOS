import { randomUUID } from 'node:crypto'
import { load } from './app-modules.mjs'

export const { Store, SCHEMA } = await load('src/offline/store.ts')
export const { createLocalClient, defaultValue } = await load('src/offline/local-client.ts')
const { setClient } = await load('src/platform/supabase-server.ts')

export const USER = '11111111-1111-4111-8111-111111111111'

/** A disk in memory that can be told to fail. */
export function memoryDisk() {
  const rows = new Map()
  const edits = new Map()
  const kept = []
  return {
    fail: false,
    async load() { return structuredClone({ rows: [...rows.values()], edits: [...edits.values()], kept }) },
    async save({ rows: changed, edits: added, removed, kept: keep }) {
      if (this.fail) throw new Error('disk full')
      for (const { table, key, row } of structuredClone(changed)) { if (row) rows.set(`${table}/${key}`, { table, key, row }); else rows.delete(`${table}/${key}`) }
      for (const edit of structuredClone(added)) edits.set(edit.id, edit)
      for (const id of removed) {
        edits.delete(id)
        const at = kept.findIndex((item) => item.id === id)
        if (at >= 0) kept.splice(at, 1)
      }
      kept.push(...structuredClone(keep))
    },
  }
}

/** A phone with one signed-in user. Its client is the one the website's services and actions use. */
export async function phone({ disk = memoryDisk(), timeZone = 'Asia/Kolkata' } = {}) {
  const store = new Store(disk)
  await store.open()
  const client = createLocalClient({ store, newId: randomUUID, user: async () => ({ user: { id: USER, email: 'a@example.com', user_metadata: {} }, error: null }) })
  if (!store.get('profiles', USER)) await client.from('profiles').insert({ id: USER, display_name: 'A', timezone: timeZone })
  setClient(client)
  return { store, client, disk, rows: (table) => [...store.entries(table)].map(([, row]) => row) }
}
