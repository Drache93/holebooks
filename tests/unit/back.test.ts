import { test, expect } from 'vitest'
import { nextDepth } from '../../src/lib/back.ts'

test('the first page is the bottom: back from it closes the app', () => {
	expect(nextDepth(null, { type: 'enter' }, 'navigate')).toBe(0)
})

test('each page opened in the app is one more step back', () => {
	let depth = nextDepth(null, { type: 'enter' }, 'navigate')
	depth = nextDepth(depth, { type: 'link' })
	depth = nextDepth(depth, { type: 'goto' })
	depth = nextDepth(depth, { type: 'form' })
	expect(depth).toBe(3)
	expect(nextDepth(depth, { type: 'popstate', delta: -1 })).toBe(2)
	expect(nextDepth(depth, { type: 'popstate', delta: 1 })).toBe(4)
})

test('a full page load counts too, and a reload changes nothing', () => {
	expect(nextDepth(2, { type: 'enter' }, 'navigate')).toBe(3)
	expect(nextDepth(2, { type: 'enter' }, 'reload')).toBe(2)
	expect(nextDepth(2, { type: 'enter' }, 'back_forward')).toBe(1)
})

test('going back never goes below the first page', () => {
	expect(nextDepth(0, { type: 'popstate', delta: -3 })).toBe(0)
	expect(nextDepth(0, { type: 'enter' }, 'back_forward')).toBe(0)
})
