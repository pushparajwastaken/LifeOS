'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { addItemAction, type AddItemResult } from '@/features/add/add-actions'
import type { AddItem } from '@/features/add/add-domain'
import { actionSession, field, finish } from '@/features/pillars/pillar-actions-kit'
import { changePreferences } from '@/features/settings/preferences-service'
import { suggestionSchema } from './suggestion-domain'

/** "Skip for now" on the first visit. */
export async function finishWelcomeAction(): Promise<void> {
  const { supabase, userId } = await actionSession()
  if (!(await changePreferences(supabase, userId, { welcomed: true }))) finish('/', 'save-failed')
  revalidatePath('/', 'layout')
  redirect('/')
}

/** Saves the first thing. Once it is saved the first visit is over, even if that could not be written down. */
export async function addFirstItemAction(input: AddItem): Promise<AddItemResult> {
  const result = await addItemAction(input)
  if (result.ok) {
    const { supabase, userId } = await actionSession()
    await changePreferences(supabase, userId, { welcomed: true })
  }
  return result
}

/** "No thanks". */
export async function dismissSuggestionAction(formData: FormData): Promise<void> {
  const id = suggestionSchema.safeParse(field(formData, 'id'))
  if (!id.success) finish('/', 'save-failed')
  const { supabase, userId } = await actionSession()
  const saved = await changePreferences(supabase, userId, ({ dismissed }) => ({ dismissed: [...new Set([...dismissed, id.data])] }))
  if (!saved) finish('/', 'save-failed')
  revalidatePath('/')
  redirect('/')
}
