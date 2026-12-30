// Keeps the store in a SQLite file. Written against a small interface so tests can use Node's own SQLite.
import type { Disk, Edit, Kept, Row } from './store'

export type Sql = {
  exec(sql: string): Promise<unknown>
  run(sql: string, values: Array<string | null>): Promise<unknown>
  all(sql: string): Promise<Array<Record<string, unknown>>>
  /** Runs `work` so that all of it is saved or none of it. */
  together(work: (sql: Pick<Sql, 'run'>) => Promise<void>): Promise<void>
}

const TABLES = `
create table if not exists records (name text not null, key text not null, json text not null, primary key (name, key)) without rowid;
create table if not exists edits (position integer primary key autoincrement, id text not null unique, json text not null);
create table if not exists kept (id text primary key, json text not null);
`

export async function openSqliteDisk(sql: Sql): Promise<Disk> {
  await sql.exec(TABLES)
  const read = async <T>(query: string) => (await sql.all(query)).map((row) => JSON.parse(String(row.json)) as T)
  return {
    async load() {
      const rows = (await sql.all('select name, key, json from records')).map((row) => ({ table: String(row.name), key: String(row.key), row: JSON.parse(String(row.json)) as Row }))
      return { rows, edits: await read<Edit>('select json from edits order by position'), kept: await read<Kept>('select json from kept order by rowid') }
    },
    save: ({ rows, edits, removed, kept }) => sql.together(async ({ run }) => {
      for (const { table, key, row } of rows) {
        if (row) await run('insert into records (name, key, json) values (?, ?, ?) on conflict (name, key) do update set json = excluded.json', [table, key, JSON.stringify(row)])
        else await run('delete from records where name = ? and key = ?', [table, key])
      }
      for (const id of removed) {
        await run('delete from edits where id = ?', [id])
        await run('delete from kept where id = ?', [id])
      }
      // Updating in place keeps an edit's turn in the queue.
      for (const edit of edits) await run('insert into edits (id, json) values (?, ?) on conflict (id) do update set json = excluded.json', [edit.id, JSON.stringify(edit)])
      for (const item of kept) await run('insert into kept (id, json) values (?, ?)', [item.id, JSON.stringify(item)])
    }),
  }
}
