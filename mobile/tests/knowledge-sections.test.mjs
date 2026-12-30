// Professional, Intellectual, Academic, Side quests, Library, Knowledge vault, imports, insights, settings and search.
import assert from 'node:assert/strict'
import test from 'node:test'
import { load } from './helpers/app-modules.mjs'
import { names, save, valuesOf, websiteFields } from './helpers/forms.mjs'
import { USER, phone } from './helpers/local.mjs'

const professional = await load('src/data/professional.ts')
const professionalActions = await load('../features/professional/professional-actions.ts')
const intellectual = await load('src/data/intellectual.ts')
const intellectualActions = await load('../features/intellectual/intellectual-actions.ts')
const academic = await load('src/data/academic.ts')
const academicActions = await load('../features/academic/academic-actions.ts')
const quests = await load('src/data/quests.ts')
const questActions = await load('../features/quests/quest-actions.ts')
const library = await load('src/data/library.ts')
const resourceActions = await load('../features/resources/resource-actions.ts')
const knowledge = await load('src/data/knowledge.ts')
const noteActions = await load('../features/notes/note-actions.ts')
const connectionActions = await load('../features/notes/note-connection-actions.ts')
const imports = await load('src/data/imports.ts')
const importActions = await load('../features/imports/import-actions.ts')
const insights = await load('src/data/insights.ts')
const reviewActions = await load('../features/reviews/review-actions.ts')
const settings = await load('src/data/settings.ts')
const settingsActions = await load('../features/settings/settings-actions.ts')
const { search } = await load('src/data/search.ts')
const forms = await load('src/data/form-fields.ts')
const { runAction } = await load('src/platform/run-action.ts')
const { createTaskPageAction } = await load('../features/tasks/task-actions.ts')
const { taskFields } = await load('src/data/tasks.ts')

const NOW = { today: '2026-12-29', nowTime: '09:00' }
const ok = async (action, fields) => {
  const notice = await save(action, fields)
  assert.doesNotMatch(notice ?? '', /invalid|failed|future|not-found|unconfirmed/)
  return notice
}

test('forms ask for the same fields as the website', () => {
  assert.deepEqual(names(quests.questFields()), websiteFields('quests/components/quest-editor-form.tsx'))
  assert.deepEqual(names(library.resourceFields()), websiteFields('resources/components/resource-form.tsx'))
  assert.deepEqual(names(knowledge.noteFields()), websiteFields('notes/components/note-editor-form.tsx'))
  assert.deepEqual(names(settings.profileFields({ displayName: '', timeZone: 'UTC' })), websiteFields('settings/components/account-settings.tsx', 'action={updateProfileAction}', '</form>'))
  for (const [action, fields] of [['createProjectAction', professional.projectFields(NOW.today)], ['logDsaAction', professional.dsaFields(NOW)]]) {
    assert.deepEqual(names(fields), websiteFields('professional/components/professional-overview.tsx', `action={${action}}`, '</form>'), action)
  }
  assert.deepEqual(names(intellectual.bookFields()), websiteFields('intellectual/components/intellectual-overview.tsx', 'action={createBookAction}', '</form>'))
  assert.deepEqual(names(academic.assessmentFields(NOW.today)), websiteFields('academic/components/subject-detail.tsx', 'action={addAssessmentAction}', '</form>'))
})

test('a project, its tasks and what was logged on it', async () => {
  const { client } = await phone()
  const now = await professional.loadProfessional(client, USER)
  await ok(professionalActions.createProjectAction, { ...valuesOf(professional.projectFields(now.today)), name: 'Site' })
  const [project] = (await professional.loadProfessional(client, USER)).projects
  await ok(professionalActions.updateProjectAction, { ...valuesOf(professional.projectFields(now.today, project)), projectId: project.id })
  const read = async () => (await professional.loadProject(client, USER, project.id)).detail
  // The overview also counts tasks; the project's own page does that separately.
  assert.deepEqual({ ...(await read()).project, updated_at: null, progress: project.progress }, { ...project, updated_at: null })
  await ok(professionalActions.addMilestoneAction, { projectId: project.id, title: 'Launch' })
  await ok(professionalActions.addProjectTaskAction, { ...valuesOf(professional.projectTaskFields((await read()).milestones)), projectId: project.id, title: 'Copy' })
  await ok(professionalActions.logCodingAction, { ...valuesOf(professional.codingFields(now)), projectId: project.id, minutes: '45', date: now.today, time: '00:00' })
  await ok(professionalActions.logShippedAction, { ...valuesOf(professional.shippedFields(now)), title: 'Home page' })
  await ok(professionalActions.logDsaAction, { ...valuesOf(professional.dsaFields(now)), problem: 'Two Sum' })
  const detail = await read()
  assert.deepEqual([detail.milestones.length, detail.tasks.length], [1, 1])
})

test('a book moves on as pages are logged', async () => {
  const { client } = await phone()
  const { today } = await intellectual.loadIntellectual(client, USER)
  const { path } = await runAction(intellectualActions.createBookAction, { ...valuesOf(intellectual.bookFields()), title: 'Dune', totalPages: '400' })
  const bookId = forms.savedId(path, '/intellectual/books') ?? (await intellectual.loadIntellectual(client, USER)).books[0].id
  await ok(intellectualActions.logReadingAction, { ...valuesOf(intellectual.readingFields(today)), bookId, pages: '100' })
  const { detail } = await intellectual.loadBook(client, USER, bookId)
  assert.equal(intellectual.bookProgressText(detail.progress, detail.book.total_pages), '100 of 400 pages, 25%')
})

test('a subject with topics, cards, tests and mistakes', async () => {
  const { client } = await phone()
  const { today } = await academic.loadAcademic(client, USER)
  await ok(academicActions.createSubjectAction, { ...valuesOf(academic.subjectFields()), name: 'Maths' })
  const subjectId = (await academic.loadAcademic(client, USER)).subjects[0].id
  const read = async () => (await academic.loadSubject(client, USER, subjectId)).detail
  await ok(academicActions.addTopicAction, { subjectId, name: 'Matrices' })
  const { topics } = await read()
  await ok(academicActions.addRevisionAction, { ...valuesOf(academic.cardFields(topics)), subjectId, title: 'What is a basis?', topicId: topics[0].id })
  await ok(academicActions.addAssessmentAction, { ...valuesOf(academic.assessmentFields(today)), subjectId, title: 'Quiz', score: '8', maxScore: '10' })
  await ok(academicActions.addErrorAction, { ...valuesOf(academic.mistakeFields(topics)), subjectId, prompt: 'Sign' })
  const detail = await read()
  // The website schedules a new card's first review for straight away.
  assert.equal(academic.cardState(detail.revisions[0], new Date(), 'UTC'), 'Due now')
  assert.deepEqual([detail.assessments.length, detail.errors.length], [1, 1])
})

test('a quest keeps its design, and links to notes, resources and sessions', async () => {
  const { client } = await phone()
  const made = await runAction(questActions.createQuestAction, { ...valuesOf(quests.questFields()), title: 'Compilers', structure: 'structured', weeklyTargetMinutes: '120' })
  const questId = forms.savedId(made.path, '/quests')
  const read = async () => (await quests.loadQuest(client, USER, questId)).detail
  const { quest } = await read()
  await ok(questActions.updateQuestAction, { ...valuesOf(quests.questFields(quest)), questId })
  assert.deepEqual({ ...(await read()).quest, updated_at: null }, { ...quest, updated_at: null })
  await ok(questActions.addObjectiveAction, { questId, title: 'Write a lexer' })
  await ok(questActions.addMilestoneAction, { ...valuesOf(quests.questMilestoneFields()), questId, title: 'Parser' })
  const { milestones } = await read()
  await ok(questActions.toggleMilestoneAction, { questId, milestoneId: milestones[0].id, completed: 'true' })
  const here = { questId, returnTo: `/quests/${questId}` }
  assert.equal(await ok(resourceActions.createResourceAction, { ...valuesOf(library.resourceFields(undefined, true)), url: 'https://example.com/lexers', ...here }), 'resource-added-attached')
  await ok(noteActions.createNoteAction, { title: 'Tokens', body: 'Regular languages', noteType: 'research', ...here })
  const detail = await read()
  assert.deepEqual([quests.questProgressText(detail.progress), detail.progress.percent, detail.objectives.length, detail.resources.attached.length, detail.notes.length], ['1 of 1 milestones', 100, 1, 1, 1])
  await ok(questActions.deleteQuestAction, { questId, confirm: 'delete' })
  assert.equal(await read(), null)
  assert.equal((await knowledge.loadNotes(client, USER, 'unlinked', '')).notes.length, 1)
})

test('notes can be found, tagged and linked, and a link is saved once', async () => {
  const { client } = await phone()
  const add = async (title, body) => forms.savedId((await runAction(noteActions.createNoteAction, { ...valuesOf(knowledge.noteFields()), title, body })).path, '/knowledge')
  const [noteId, other] = [await add('Memory', 'Spaced repetition works'), await add('Sleep', 'Rest matters')]
  assert.deepEqual((await knowledge.loadNotes(client, USER, 'all', 'repetition')).notes.map(({ title }) => title), ['Memory'])
  await ok(connectionActions.addNoteTagAction, { noteId, tag: 'learning' })
  await ok(connectionActions.linkNotesAction, { noteId, targetId: other, relation: 'related' })
  const { connections } = await knowledge.loadNote(client, USER, noteId)
  assert.deepEqual([connections.tags.length, connections.links.length], [1, 1])

  const add2 = (url) => runAction(resourceActions.createResourceAction, { ...valuesOf(library.resourceFields()), url, returnTo: '/library' })
  const first = await add2('https://example.com/a?utm_source=x')
  const again = await add2('https://www.example.com/a')
  assert.deepEqual([again.path, again.notice], [first.path, 'resource-exists'])
  const filters = { status: 'active', type: 'all', questId: null, query: null }
  assert.equal((await library.loadLibrary(client, USER, filters)).resources.length, 1)
  assert.equal((await library.loadLibrary(client, USER, { ...filters, status: 'completed' })).resources.length, 0)
})

test('5,000 bookmarks can be reviewed and imported, and known links are left alone', async () => {
  const { client, rows } = await phone()
  await ok(resourceActions.createResourceAction, { ...valuesOf(library.resourceFields()), url: 'https://example.com/page/7', title: 'Mine', returnTo: '/library' })
  const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<DL><p>\n<DT><H3>Reading</H3>\n<DL><p>\n${Array.from({ length: 5000 }, (_, index) => `<DT><A HREF="https://example.com/page/${index}">Page ${index}</A>`).join('\n')}\n</DL><p>\n</DL><p>`
  const file = imports.bookmarksFile({ name: 'document%3A31', size: html.length, text: async () => html })
  assert.equal(file.name, 'Bookmarks.html')
  const started = Date.now()
  const { path, notice } = await runAction(importActions.stageChromeImportAction, { file })
  assert.equal(notice, 'import-staged')
  const runId = forms.savedId(path, '/library/import')
  const { detail } = await imports.loadImport(client, USER, runId)
  assert.equal(imports.byFolder(detail.candidates)[0].items.length, 5000)
  const chosen = detail.candidates.filter((candidate) => imports.isChosen({ [detail.candidates[0].id]: false }, candidate)).map(({ id }) => id)
  assert.equal(chosen.length, 4998)
  assert.equal(await save(importActions.confirmImportAction, { runId, questId: '', candidate: chosen }), 'import-completed')
  assert.ok(Date.now() - started < 20_000, `${Date.now() - started} ms`)
  assert.deepEqual([rows('learning_resources').length, rows('import_candidates').length], [4999, 0])
  assert.ok(rows('learning_resources').some(({ title }) => title === 'Mine'))
  assert.equal(await save(importActions.stageChromeImportAction, { file: { name: 'a.html', size: 4, text: async () => 'text' } }), 'import-not-bookmarks')
})

test('a weekly review is saved for its week, and the month shows the day', async () => {
  const { client } = await phone()
  const now = await insights.loadReview(client, USER, null)
  assert.equal(await save(reviewActions.saveWeeklyReviewAction, { ...valuesOf(insights.reviewFields(null)), wins: 'Slept', week: now.before }), 'weekly-review-saved')
  const before = await insights.loadReview(client, USER, now.before)
  assert.deepEqual([before.current, before.review.wins, (await insights.loadReview(client, USER, null)).review], [false, 'Slept', null])

  await ok(createTaskPageAction, { ...valuesOf(taskFields()), title: 'Pay rent', dueDate: now.today, dueTime: '23:59' })
  const month = await insights.loadMonth(client, USER, null)
  assert.equal(insights.shownDay(null, month.month, month.today), month.today)
  assert.deepEqual(insights.itemsOn(month.items, month.today).map(({ kind, title }) => [kind, title]), [['task_due', 'Pay rent']])
})

test('settings are saved, and the export has every record', async () => {
  const { client } = await phone()
  const profile = await settings.loadSettings(client, USER)
  assert.equal(await save(settingsActions.updateProfileAction, { ...valuesOf(settings.profileFields(profile)), timeZone: 'Europe/Paris' }), 'profile-saved')
  assert.equal((await settings.loadSettings(client, USER)).timeZone, 'Europe/Paris')
  assert.equal(settings.phoneTimeZone('Asia/Calcutta'), 'Asia/Kolkata')
  assert.equal(settings.phoneZoneOffer('Asia/Kolkata', 'Asia/Kolkata'), null)
  assert.equal(settings.phoneZoneOffer('Europe/Paris', 'Asia/Kolkata').zone, 'Asia/Kolkata')
  const file = JSON.parse(await settings.exportData(client, { id: USER, email: 'a@example.com' }, new Date('2026-12-29T00:00:00Z')))
  assert.deepEqual([file.format, file.tables.profiles.rows.length, file.tables.profiles.rows[0].timezone], ['lifeos-export', 1, 'Europe/Paris'])
  assert.ok(Object.values(file.tables).every(({ error, truncated }) => !error && !truncated))
})

test('search opens the task itself, and long lists can be narrowed', async () => {
  const { client, rows } = await phone()
  await ok(createTaskPageAction, { ...valuesOf(taskFields()), title: 'Call the bank' })
  const { sources } = await search(client, USER, ' BANK ')
  const { items } = sources.find(({ type }) => type === 'task')
  assert.deepEqual(items.map(({ title, href }) => [title, href]), [['Call the bank', `/tasks/${rows('tasks')[0].id}`]])
  assert.deepEqual((await search(client, USER, '  ')).sources, [])
  const zones = settings.profileFields({ displayName: '', timeZone: 'UTC' })[1].options
  assert.deepEqual(forms.matchingOptions(zones, 'new york').found.map(({ value }) => value), ['America/New_York'])
  assert.ok(forms.matchingOptions(zones, '').more > 300)
})
