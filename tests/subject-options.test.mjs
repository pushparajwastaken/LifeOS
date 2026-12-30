// Choosing a subject for a to-do or a note.
import assert from 'node:assert/strict'
import test from 'node:test'
import { load, runAction } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const { createTaskPageAction, updateTaskAction } = await load('features/tasks/task-actions.ts')
const { getTasksPageData } = await load('features/tasks/task-service.ts')
const { createNoteAction, updateNoteAction } = await load('features/notes/note-actions.ts')
const { getNoteListData, getOwnedNote } = await load('features/notes/note-service.ts')
const { getSubjectOptions } = await load('features/academic/subject-options.ts')

const ID = '11111111-1111-4111-8111-111111111111'
const MATHS = '22222222-2222-4222-8222-222222222222'
const BIOLOGY = '33333333-3333-4333-8333-333333333333'
const THEIRS = '44444444-4444-4444-8444-444444444444'

const kinds = [
  { name: 'to-do', table: 'tasks', create: createTaskPageAction, update: updateTaskAction, fields: { title: 'Essay' }, id: { taskId: ID } },
  { name: 'note', table: 'knowledge_notes', create: createNoteAction, update: updateNoteAction, fields: { title: 'Essay', noteType: 'idea' }, id: { noteId: ID } },
]
const setup = (table) => fakeSupabase({
  profiles: [],
  tasks: [],
  knowledge_notes: [],
  subjects: [{ id: MATHS, user_id: 'user-1', name: 'Maths' }, { id: BIOLOGY, user_id: 'user-1', name: 'Biology' }, { id: THEIRS, user_id: 'user-2', name: 'Theirs' }],
  ...(table && { [table]: [{ id: ID, user_id: 'user-1', title: 'Old', status: 'todo', subject_id: MATHS }] }),
})
const run = async (action, client, fields) => new URL(await runAction(action, client, fields), 'http://x').searchParams.get('notice')

for (const { name, table, create, update, fields, id } of kinds) {
  test(`${name}: an owned subject is saved, and "No subject" saves none`, async () => {
    for (const [subjectId, stored] of [[BIOLOGY, BIOLOGY], ['', null]]) {
      const created = setup()
      await run(create, created, { ...fields, subjectId })
      assert.equal(created.tables[table][0].subject_id, stored)

      const updated = setup(table)
      await run(update, updated, { ...fields, ...id, subjectId })
      assert.equal(updated.tables[table][0].title, 'Essay')
      assert.equal(updated.tables[table][0].subject_id, stored)
    }
  })

  test(`${name}: someone else's subject or a bad id saves nothing`, async () => {
    for (const subjectId of [THEIRS, 'maths']) {
      const created = setup()
      assert.equal(await run(create, created, { ...fields, subjectId }), 'record-not-found')
      assert.equal(created.tables[table].length, 0)

      const updated = setup(table)
      assert.equal(await run(update, updated, { ...fields, ...id, subjectId }), 'record-not-found')
      assert.equal(updated.tables[table][0].title, 'Old')
      assert.equal(updated.tables[table][0].subject_id, MATHS)
    }
  })

  test(`${name}: a form without the field, from a page opened before a release, leaves the subject alone`, async () => {
    const client = setup(table)
    await run(update, client, { ...fields, ...id })
    assert.equal(client.tables[table][0].title, 'Essay')
    assert.equal(client.tables[table][0].subject_id, MATHS)
  })
}

test('the pages get the subject of each to-do and note', async () => {
  const tasks = await getTasksPageData(setup('tasks'), 'user-1', { view: 'open', pillar: null, query: null }, 'UTC')
  assert.equal(tasks.tasks[0].subjectId, MATHS)
  const notes = await getNoteListData(setup('knowledge_notes'), 'user-1', 'all')
  assert.equal(notes.notes[0].subject_id, MATHS)
  assert.equal((await getOwnedNote(setup('knowledge_notes'), 'user-1', ID)).subject_id, MATHS)
})

test('the choices are the user\'s own subjects, by name; none when they cannot be read', async () => {
  const client = setup()
  assert.deepEqual((await getSubjectOptions(client, 'user-1')).map(({ name }) => name), ['Biology', 'Maths'])
  client.fail({ table: 'subjects' })
  assert.deepEqual(await getSubjectOptions(client, 'user-1'), [])
})
