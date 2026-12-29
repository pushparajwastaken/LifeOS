'use server'

import { actionSession, field, finisher, isUuid, requireId, type Finish } from '@/features/pillars/pillar-actions-kit'
import { groupNameSchema, inviteDaysSchema, invitePath, type GroupRefresh } from './group-domain'
import { getMembers } from './group-service'

// Groups are written only by database functions. Each one works from the signed-in user and answers false or null
// when they may not make the change, so ownership is checked there, in the same step as the write.

const finish: Finish = finisher('/groups')

type StatusAnswer = { status?: string; group_id?: string } | null

const groupFrom = (formData: FormData) => {
  const groupId = requireId(formData, 'groupId', '/groups')
  return { groupId, path: `/groups/${groupId}` }
}

/** Ends an action whose function answers whether it did anything. Refused means not the manager, or no such group. */
function conclude(path: string, { data, error }: { data: unknown; error: unknown }, done: string, notice: string, anchor = ''): never {
  if (error) finish(path, 'save-failed')
  if (!data) finish('/groups', 'record-not-found')
  finish(done, notice, anchor)
}

export async function createGroupAction(formData: FormData): Promise<void> {
  const name = groupNameSchema.safeParse(field(formData, 'name'))
  if (!name.success) finish('/groups', 'group-invalid')
  const { supabase } = await actionSession()
  const { data, error } = await supabase.rpc('lifeos_group_create', { p_name: name.data })
  const answer = data as StatusAnswer
  if (!error && answer?.status === 'created' && isUuid(answer.group_id)) finish(`/groups/${answer.group_id}`, 'group-created')
  if (!error && answer?.status === 'needs_name') finish('/groups', 'group-needs-name')
  if (!error && answer?.status === 'limit') finish('/groups', 'group-limit')
  finish('/groups', 'save-failed')
}

export async function renameGroupAction(formData: FormData): Promise<void> {
  const { groupId, path } = groupFrom(formData)
  const name = groupNameSchema.safeParse(field(formData, 'name'))
  if (!name.success) finish(path, 'group-invalid', '#manage-group')
  const { supabase } = await actionSession()
  conclude(path, await supabase.rpc('lifeos_group_rename', { p_group_id: groupId, p_name: name.data }), path, 'group-updated')
}

export async function deleteGroupAction(formData: FormData): Promise<void> {
  const { groupId, path } = groupFrom(formData)
  if (field(formData, 'confirm') !== 'delete') finish(path, 'delete-confirm', '#manage-group')
  const { supabase } = await actionSession()
  conclude(path, await supabase.rpc('lifeos_group_delete', { p_group_id: groupId }), '/groups', 'group-deleted')
}

export async function leaveGroupAction(formData: FormData): Promise<void> {
  const { groupId, path } = groupFrom(formData)
  if (field(formData, 'confirm') !== 'leave') finish(path, 'input-invalid', '#leave-group')
  const { supabase } = await actionSession()
  conclude(path, await supabase.rpc('lifeos_group_leave', { p_group_id: groupId }), '/groups', 'group-left')
}

export async function removeMemberAction(formData: FormData): Promise<void> {
  const { groupId, path } = groupFrom(formData)
  const profileId = field(formData, 'profileId')
  if (!isUuid(profileId) || field(formData, 'confirm') !== 'remove') finish(path, 'input-invalid', '#manage-group')
  const { supabase } = await actionSession()
  conclude(path, await supabase.rpc('lifeos_group_remove', { p_group_id: groupId, p_profile_id: profileId }), path, 'group-member-removed')
}

export async function resetInviteAction(formData: FormData): Promise<void> {
  const { groupId, path } = groupFrom(formData)
  const days = inviteDaysSchema.safeParse({ days: field(formData, 'days'), never: field(formData, 'never') })
  if (!days.success) finish(path, 'input-invalid', '#invitation')
  const { supabase } = await actionSession()
  conclude(path, await supabase.rpc('lifeos_group_invite_reset', { p_group_id: groupId, p_days: days.data }), path, 'group-invite-created', '#invitation')
}

export async function joinGroupAction(formData: FormData): Promise<void> {
  const token = field(formData, 'token')
  if (!isUuid(token)) finish('/groups', 'group-invite-invalid')
  const { supabase } = await actionSession()
  const { data, error } = await supabase.rpc('lifeos_group_join', { p_token: token })
  const answer = data as StatusAnswer
  if (error || !answer) finish(invitePath(token), 'save-failed')
  if (answer.status === 'invalid') finish('/groups', 'group-invite-invalid')
  if (answer.status === 'full') finish('/groups', 'group-full')
  if (answer.status === 'limit') finish('/groups', 'group-limit')
  // Stays on the invitation, so it is still at hand after choosing a name.
  if (answer.status === 'needs_name') finish(invitePath(token), 'group-needs-name')
  if (!isUuid(answer.group_id)) finish(invitePath(token), 'save-failed')
  finish(`/groups/${answer.group_id}`, answer.status === 'joined' ? 'group-joined' : 'group-already-member')
}

/**
 * The member list again, for the open group page. A read, so it returns data instead of redirecting. Every failure is
 * an answer, an ended session included: a refresh in the background must not move someone to the login page.
 */
export async function refreshGroupAction(groupId: unknown): Promise<GroupRefresh> {
  if (!isUuid(groupId)) return { status: 'failed' }
  try {
    const { supabase } = await actionSession()
    const members = await getMembers(supabase, groupId)
    if (!members) return { status: 'failed' }
    return members.length > 0 ? { status: 'ok', members, loadedAt: new Date().toISOString() } : { status: 'gone' }
  } catch {
    return { status: 'failed' }
  }
}
