import { test, expect, vi } from 'vitest'
import { typing, watch } from '../../src/lib/live.ts'

const el = (tagName: string, more: object = {}) => ({ tagName, ...more }) as unknown as Element

test('a load waits while the user types in a field, not while a button has focus', () => {
	expect(typing(null)).toBe(false)
	expect(typing(el('BODY'))).toBe(false)
	expect(typing(el('TEXTAREA'))).toBe(true)
	expect(typing(el('SELECT'))).toBe(true)
	expect(typing(el('INPUT', { type: 'text' }))).toBe(true)
	expect(typing(el('INPUT', { type: 'number' }))).toBe(true)
	expect(typing(el('INPUT', { type: 'submit' }))).toBe(false)
	expect(typing(el('BUTTON'))).toBe(false)
	expect(typing(el('DIV', { isContentEditable: true }))).toBe(true)
})

test('a page loads again each time the version moves on, and not at first', async () => {
	const versions = ['a', 'a', 'b', 'b', 'c']
	const read = vi.fn(async () => versions.shift() ?? 'c')
	const changed = vi.fn()
	const stop = watch(read, changed, 1)
	await vi.waitFor(() => expect(read.mock.calls.length).toBeGreaterThanOrEqual(6))
	expect(changed).toHaveBeenCalledTimes(2)
	stop()
	const calls = read.mock.calls.length
	await new Promise((r) => setTimeout(r, 20))
	expect(read.mock.calls.length, 'stopped').toBeLessThanOrEqual(calls + 1)
})

test('a failed ask is tried again', async () => {
	let n = 0
	const read = vi.fn(async () => {
		if (++n === 2) throw new Error('closing')
		return n < 3 ? 'a' : 'b'
	})
	const changed = vi.fn()
	const stop = watch(read, changed, 1)
	await vi.waitFor(() => expect(changed).toHaveBeenCalledTimes(1))
	stop()
})
