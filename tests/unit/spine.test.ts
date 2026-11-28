import { describe, test, expect } from 'vitest'
import { SPINE, bookColor, initials } from '../../src/lib/cover.ts'

describe('a book without a cover picture', () => {
	test('keeps one spine colour, from its id', () => {
		expect(bookColor('abc')).toBe(bookColor('abc'))
		expect(SPINE).toContain(bookColor('3f2b9c1e-0000-4000-8000-000000000000'))
		expect(new Set(['1', '2', '3', '4', '5', '6', '7', '8'].map(bookColor)).size).toBeGreaterThan(1)
	})

	test('shows the first letters of its first two long words', () => {
		expect(initials('The Remains of the Day')).toBe('TR')
		expect(initials('a tale of two cities')).toBe('TT')
		expect(initials('It')).toBe('')
	})
})
