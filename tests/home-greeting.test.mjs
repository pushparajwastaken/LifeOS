import assert from 'node:assert/strict'
import test from 'node:test'
import { firstName, greetingFor } from '../features/dashboard/home-greeting.ts'

test('greeting follows the hour in the profile timezone', () => {
  assert.equal(greetingFor(new Date('2026-11-30T03:30:00Z'), 'Asia/Kolkata'), 'good morning') // 09:00 IST
  assert.equal(greetingFor(new Date('2026-11-30T09:30:00Z'), 'Asia/Kolkata'), 'good afternoon') // 15:00
  assert.equal(greetingFor(new Date('2026-11-30T14:30:00Z'), 'Asia/Kolkata'), 'good evening') // 20:00
  assert.equal(greetingFor(new Date('2026-11-30T20:30:00Z'), 'Asia/Kolkata'), 'good evening') // 02:00 next day
  assert.equal(greetingFor(new Date('2026-11-30T12:00:00Z'), 'Not/AZone'), 'good afternoon') // bad zone falls back to UTC
})

test('first name is the first word, and the fallback name is not used', () => {
  assert.equal(firstName('Pushparaj Singh'), 'Pushparaj')
  assert.equal(firstName('  ada  '), 'ada')
  assert.equal(firstName('Your space'), null)
  assert.equal(firstName(''), null)
})
