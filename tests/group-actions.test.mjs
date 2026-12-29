import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'
import { load, runAction } from './helpers/app-modules.mjs'
import { fakeSupabase } from './helpers/fake-supabase.mjs'

const actions = await load('features/groups/group-actions.ts')
const service = await load('features/groups/group-service.ts')
const { decideRoute, safeNextPath } = await load('lib/supabase/route-decision.ts')

const GROUP = '11111111-1111-4111-8111-111111111111'
const PERSON = '22222222-2222-4222-8222-222222222222'
const TOKEN = '33333333-3333-4333-8333-333333333333'
const PAGE = `/groups/${GROUP}`
const INVITE = `/groups/join/${TOKEN}`

/** A client whose database function `name` answers `result`. */
function answering(name, result, tables = {}) {
  const client = fakeSupabase(tables)
  client.functions[name] = () => result
  return client
}
const sent = (client) => client.calls.filter(({ operation }) => operation === 'rpc').map(({ name, values }) => ({ name, values }))

test('creating a group opens it, or says why not', async () => {
  const outcome = async (result) => {
    const client = answering('lifeos_group_create', result)
    return [await runAction(actions.createGroupAction, client, { name: '  Finals ' }), sent(client)]
  }
  assert.deepEqual(await outcome({ status: 'created', group_id: GROUP }), [`${PAGE}?notice=group-created`, [{ name: 'lifeos_group_create', values: { p_name: 'Finals' } }]])
  assert.equal((await outcome({ status: 'needs_name' }))[0], '/groups?notice=group-needs-name')
  assert.equal((await outcome({ status: 'limit' }))[0], '/groups?notice=group-limit')
  assert.equal((await outcome({ status: 'surprise' }))[0], '/groups?notice=save-failed')
  assert.equal((await outcome(null))[0], '/groups?notice=save-failed')
})

test('an invalid name never reaches the database', async () => {
  const client = fakeSupabase()
  assert.equal(await runAction(actions.createGroupAction, client, { name: 'a\u202Eb' }), '/groups?notice=group-invalid')
  assert.equal(await runAction(actions.renameGroupAction, client, { groupId: GROUP, name: ' ' }), `${PAGE}?notice=group-invalid#manage-group`)
  assert.deepEqual(sent(client), [])
})

const MANAGED = [
  ['renameGroupAction', 'lifeos_group_rename', { name: 'New' }, { p_group_id: GROUP, p_name: 'New' }, `${PAGE}?notice=group-updated`],
  ['deleteGroupAction', 'lifeos_group_delete', { confirm: 'delete' }, { p_group_id: GROUP }, '/groups?notice=group-deleted'],
  ['leaveGroupAction', 'lifeos_group_leave', { confirm: 'leave' }, { p_group_id: GROUP }, '/groups?notice=group-left'],
  ['removeMemberAction', 'lifeos_group_remove', { confirm: 'remove', profileId: PERSON }, { p_group_id: GROUP, p_profile_id: PERSON }, `${PAGE}?notice=group-member-removed`],
]

for (const [action, name, fields, values, done] of MANAGED) {
  test(`${action} reports success, refusal and failure`, async () => {
    const client = answering(name, true)
    assert.equal(await runAction(actions[action], client, { groupId: GROUP, ...fields }), done)
    assert.deepEqual(sent(client), [{ name, values }])
    // The database answers false when the caller may not do this, or the group is gone.
    assert.equal(await runAction(actions[action], answering(name, false), { groupId: GROUP, ...fields }), '/groups?notice=record-not-found')
    client.fail({ operation: 'rpc' })
    assert.equal(await runAction(actions[action], client, { groupId: GROUP, ...fields }), `${PAGE}?notice=save-failed`)
    assert.equal(await runAction(actions[action], client, { groupId: 'x', ...fields }), '/groups?notice=record-not-found')
  })
}

test('deleting, leaving and removing need the confirmation box', async () => {
  const client = fakeSupabase()
  assert.equal(await runAction(actions.deleteGroupAction, client, { groupId: GROUP }), `${PAGE}?notice=delete-confirm#manage-group`)
  assert.equal(await runAction(actions.leaveGroupAction, client, { groupId: GROUP }), `${PAGE}?notice=input-invalid#leave-group`)
  assert.equal(await runAction(actions.removeMemberAction, client, { groupId: GROUP, profileId: PERSON }), `${PAGE}?notice=input-invalid#manage-group`)
  assert.equal(await runAction(actions.removeMemberAction, client, { groupId: GROUP, profileId: '', confirm: 'remove' }), `${PAGE}?notice=input-invalid#manage-group`)
  assert.deepEqual(sent(client), [])
})

test('making an invitation sends its length and never puts the token in the notice', async () => {
  const client = answering('lifeos_group_invite_reset', TOKEN)
  assert.equal(await runAction(actions.resetInviteAction, client, { groupId: GROUP, days: '7' }), `${PAGE}?notice=group-invite-created#invitation`)
  assert.equal(await runAction(actions.resetInviteAction, client, { groupId: GROUP, days: '7', never: 'yes' }), `${PAGE}?notice=group-invite-created#invitation`)
  assert.deepEqual(sent(client).map(({ values }) => values), [{ p_group_id: GROUP, p_days: 7 }, { p_group_id: GROUP, p_days: null }])
  assert.equal(await runAction(actions.resetInviteAction, client, { groupId: GROUP, days: '900' }), `${PAGE}?notice=input-invalid#invitation`)
  assert.equal(await runAction(actions.resetInviteAction, answering('lifeos_group_invite_reset', null), { groupId: GROUP, days: '7' }), '/groups?notice=record-not-found')
})

test('joining goes to the group, or says why not', async () => {
  const join = (result) => runAction(actions.joinGroupAction, answering('lifeos_group_join', result), { token: TOKEN })
  assert.equal(await join({ status: 'joined', group_id: GROUP }), `${PAGE}?notice=group-joined`)
  assert.equal(await join({ status: 'already_member', group_id: GROUP }), `${PAGE}?notice=group-already-member`)
  assert.equal(await join({ status: 'invalid' }), '/groups?notice=group-invite-invalid')
  assert.equal(await join({ status: 'full' }), '/groups?notice=group-full')
  assert.equal(await join({ status: 'limit' }), '/groups?notice=group-limit')
  // Stays on the invitation, so it is still at hand after choosing a name.
  assert.equal(await join({ status: 'needs_name' }), `${INVITE}?notice=group-needs-name`)
  assert.equal(await join({ status: 'joined' }), `${INVITE}?notice=save-failed`)
  const client = fakeSupabase()
  assert.equal(await runAction(actions.joinGroupAction, client, { token: '../../evil' }), '/groups?notice=group-invite-invalid')
  assert.deepEqual(sent(client), [])
})

test('every action needs a signed-in user', async () => {
  const forms = { createGroupAction: { name: 'A' }, resetInviteAction: { days: '7' }, joinGroupAction: { token: TOKEN }, ...Object.fromEntries(MANAGED.map(([action, , fields]) => [action, fields])) }
  for (const [action, fields] of Object.entries(forms)) {
    const client = fakeSupabase({}, { user: null })
    assert.equal(await runAction(actions[action], client, { groupId: GROUP, ...fields }), '/login', action)
    assert.deepEqual(sent(client), [], action)
  }
})

const ROW = { profile_id: PERSON, public_name: 'Asha', is_me: false, is_manager: true, kind: 'study', state: 'focus', subject: null, focused_seconds: 60, today_seconds: '120' }

test('a refresh returns the members, or says it failed, without leaving the page', async () => {
  globalThis.__fakeSupabase = answering('lifeos_group_status', [ROW])
  const fresh = await actions.refreshGroupAction(GROUP)
  assert.equal(fresh.status, 'ok')
  assert.deepEqual(fresh.members, [{ ...ROW, today_seconds: 120 }])
  assert.ok(Date.parse(fresh.loadedAt) > 0)

  globalThis.__fakeSupabase.fail({ operation: 'rpc' })
  assert.deepEqual(await actions.refreshGroupAction(GROUP), { status: 'failed' })
  globalThis.__fakeSupabase = fakeSupabase({}, { user: null })
  assert.deepEqual(await actions.refreshGroupAction(GROUP), { status: 'failed' }, 'a background refresh never sends anyone to the login page')
  assert.deepEqual(await actions.refreshGroupAction({ not: 'an id' }), { status: 'failed' })
  // Members always see at least themselves, so no rows means removed, or the group was deleted.
  globalThis.__fakeSupabase = answering('lifeos_group_status', [])
  assert.deepEqual(await actions.refreshGroupAction(GROUP), { status: 'gone' })
})

const MINE = { group_id: GROUP, name: 'Finals', members: '2', is_manager: true, active_now: '1' }
const INVITE_ROW = { group_id: GROUP, user_id: 'user-1', token: TOKEN, expires_at: null }

function groupClient({ manager = true } = {}) {
  const client = fakeSupabase({ group_invites: [INVITE_ROW, { ...INVITE_ROW, group_id: PERSON, token: 'other' }] })
  client.functions.lifeos_my_groups = () => [{ ...MINE, is_manager: manager }]
  client.functions.lifeos_group_status = () => [ROW]
  client.functions.lifeos_leaderboard = () => [{ place: '1', profile_id: PERSON, public_name: 'Asha', seconds: '7200', participants: '1', is_me: false }]
  return client
}

test('the group page loads the members, the chosen board and, for the manager, the invitation', async () => {
  const client = groupClient()
  const data = await service.getGroupPage(client, 'user-1', GROUP, 'week')
  assert.equal(data.group.name, 'Finals')
  assert.equal(data.group.members, 2)
  assert.equal(data.members[0].today_seconds, 120)
  assert.deepEqual(data.board, [{ place: 1, profile_id: PERSON, public_name: 'Asha', seconds: 7200, is_me: false }])
  assert.deepEqual(data.invite, { token: TOKEN, expires_at: null })
  assert.deepEqual(sent(client).find(({ name }) => name === 'lifeos_leaderboard').values, { p_period: 'week', p_kind: 'all', p_group_id: GROUP })

  const member = groupClient({ manager: false })
  assert.equal((await service.getGroupPage(member, 'user-1', GROUP, 'day')).invite, null)
  assert.ok(!member.calls.some(({ table }) => table === 'group_invites'))
})

test('a group the user is not in does not exist for them, and a failed read is not mistaken for that', async () => {
  const client = groupClient()
  assert.equal(await service.getGroupPage(client, 'user-1', PERSON, 'day'), null)
  assert.ok(!sent(client).some(({ name }) => name === 'lifeos_group_status'))
  client.fail({ name: 'lifeos_my_groups' })
  await assert.rejects(service.getGroupPage(client, 'user-1', GROUP, 'day'))
})

test('one failed part leaves the rest of the group page readable', async () => {
  for (const [match, part] of [[{ name: 'lifeos_group_status' }, 'members'], [{ name: 'lifeos_leaderboard' }, 'board'], [{ table: 'group_invites' }, 'invite']]) {
    const client = groupClient()
    client.fail(match)
    const data = await service.getGroupPage(client, 'user-1', GROUP, 'day')
    assert.equal(data[part], 'failed', part)
    assert.equal(data.group.name, 'Finals')
  }
})

test('an invitation shows the group without joining it', async () => {
  const client = answering('lifeos_group_invite_info', [{ group_id: GROUP, name: 'Finals', members: '3', already_member: false }], { public_profiles: [{ user_id: 'user-1', public_name: 'Me', show_subject: true }] })
  assert.deepEqual(await service.getInvitation(client, 'user-1', TOKEN), {
    group: { group_id: GROUP, name: 'Finals', members: 3, already_member: false },
    profile: { public_name: 'Me', show_subject: true },
  })
  assert.deepEqual(sent(client).map(({ name }) => name), ['lifeos_group_invite_info'])
  assert.equal((await service.getInvitation(answering('lifeos_group_invite_info', []), 'user-1', TOKEN)).group, null)
  const bad = fakeSupabase()
  assert.equal((await service.getInvitation(bad, 'user-1', 'not-a-token')).group, null)
  assert.deepEqual(sent(bad), [])
  client.fail({ operation: 'rpc' })
  await assert.rejects(service.getInvitation(client, 'user-1', TOKEN), 'an outage is not an expired invitation')
})

test('a signed-out visitor comes back to the invitation after signing in', () => {
  const { location } = decideRoute('signed-out', INVITE, '')
  assert.equal(location, `/login?next=${encodeURIComponent(INVITE)}`)
  assert.equal(safeNextPath(new URL(location, 'https://lifeos.test').searchParams.get('next')), INVITE)
})

test('opening an invitation never joins: only the button can', () => {
  const root = new URL('../app/groups/', import.meta.url)
  for (const file of readdirSync(root, { recursive: true }).filter((name) => name.endsWith('.tsx'))) {
    assert.doesNotMatch(readFileSync(new URL(file.replaceAll('\\', '/'), root), 'utf8'), /joinGroupAction|lifeos_group_join/, file)
  }
  assert.match(readFileSync(new URL('../features/groups/components/invitation.tsx', import.meta.url), 'utf8'), /<form action=\{joinGroupAction\}/)
})
