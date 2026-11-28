import { test, expect } from 'vitest'
import { freeSpans } from '../../src/lib/titlebar.ts'

test('the drag strips cover the bar between its controls', () => {
	expect(freeSpans(1000, [[100, 200], [400, 500]])).toEqual([[0, 100], [200, 200], [500, 500]])
})

test('overlapping and touching controls leave no strip between them', () => {
	expect(freeSpans(600, [[300, 400], [100, 250], [240, 300]])).toEqual([[0, 100], [400, 200]])
})

test('a bar with no controls drags everywhere, and one full of them nowhere', () => {
	expect(freeSpans(800, [])).toEqual([[0, 800]])
	expect(freeSpans(800, [[0, 800]])).toEqual([])
})

test('strips stop short of a control that ends or starts part way through a pixel', () => {
	expect(freeSpans(400, [[88, 170.4], [200.6, 300]])).toEqual([[0, 88], [171, 29], [300, 100]])
})
