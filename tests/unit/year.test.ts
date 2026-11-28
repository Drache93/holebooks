import { describe, test, expect } from 'vitest'
import { isActionFailure } from '@sveltejs/kit'
import { load, actions } from '../../src/routes/year/+page.server.ts'
import { load as settings } from '../../src/routes/settings/+page.server.ts'
import { load as home } from '../../src/routes/+page.server.ts'
import { load as layout } from '../../src/routes/+layout.server.ts'
import { createBook, updateBook } from '../../src/lib/server/books.ts'
import { getGoal, setGoal, DEFAULT_GOAL } from '../../src/lib/server/goals.ts'
import { pace, paceLabel } from '../../src/lib/pace.ts'
import { byMonth, averageRating } from '../../src/lib/year.ts'
import type { Book } from '../../src/lib/types.ts'
import { useApp, form } from './helpers.ts'

const ctx = useApp()
const YEAR = new Date().getFullYear()

function add(fields: Partial<Book>) {
	return createBook(ctx.app.db!, { title: 't', author: 'a', status: 'planned', progress: 0, ...fields })
}

function setGoalForm(fields: Record<string, string | number>) {
	return actions.goal({ request: form(fields), locals: ctx.locals } as never)
}

type Year = { read: Book[]; years: number[]; stats: { goal: number } }

async function year(query = ''): Promise<Year> {
	return (await load({ locals: ctx.locals, url: new URL(`http://holebooks.test/year${query}`) } as never)) as Year
}

describe('goals', () => {
	test('a year with no goal set has the default', async () => {
		expect(await getGoal(ctx.app.db!, YEAR)).toBe(DEFAULT_GOAL)
	})

	test('each year keeps its own goal', async () => {
		await setGoal(ctx.app.db!, YEAR, 30)
		await setGoal(ctx.app.db!, YEAR - 1, 12)
		await setGoal(ctx.app.db!, YEAR, 31)
		expect(await getGoal(ctx.app.db!, YEAR)).toBe(31)
		expect(await getGoal(ctx.app.db!, YEAR - 1)).toBe(12)
	})

	test('the goal form saves a whole number from 1 to 999', async () => {
		expect(await setGoalForm({ goal: 42, year: YEAR })).toEqual({ ok: true, goal: 42 })
		expect(await getGoal(ctx.app.db!, YEAR)).toBe(42)
		for (const goal of ['0', '1000', '2.5', 'many', '']) {
			const res = await setGoalForm({ goal, year: YEAR })
			expect(isActionFailure(res) && res.status).toBe(400)
		}
		expect(await getGoal(ctx.app.db!, YEAR)).toBe(42)
	})

	test('the goal shows on Reading, Year and Settings', async () => {
		await setGoalForm({ goal: 9, year: YEAR })
		const h = (await home({ locals: ctx.locals } as never)) as { stats: { goal: number } }
		const s = (await settings({ locals: ctx.locals } as never)) as { goal: number }
		expect(h.stats.goal).toBe(9)
		expect((await year()).stats.goal).toBe(9)
		expect(s.goal).toBe(9)
	})
})

describe('Reading', () => {
	test('lists books being read, latest started first, and what is next, oldest added first', async () => {
		const a = await add({ status: 'reading', dateStarted: '2026-01-01' })
		const b = await add({ status: 'reading', dateStarted: '2026-02-01' })
		const d = await add({ status: 'planned' })
		const c = await add({ status: 'planned' })
		await updateBook(ctx.app.db!, c.id, { dateAdded: '2026-01-01' })
		await updateBook(ctx.app.db!, d.id, { dateAdded: '2026-03-01' })
		await add({ status: 'read', dateRead: `${YEAR}-01-05` })
		const h = (await home({ locals: ctx.locals } as never)) as { reading: Book[]; upNext: Book[]; empty: boolean }
		expect(h.reading.map((x) => x.id)).toEqual([b.id, a.id])
		expect(h.upNext.map((x) => x.id)).toEqual([c.id, d.id])
		expect(h.empty).toBe(false)
	})

	test('says when the library is empty, for the first run', async () => {
		const h = (await home({ locals: ctx.locals } as never)) as { empty: boolean }
		expect(h.empty).toBe(true)
	})
})

describe('Year', () => {
	test('lists the year\'s finished books, latest first, and the years to step through', async () => {
		const old = await add({ status: 'read', dateRead: `${YEAR}-02-01` })
		const recent = await add({ status: 'read', dateRead: `${YEAR}-05-01` })
		const before = await add({ status: 'read', dateRead: `${YEAR - 2}-05-01` })
		const y = await year()
		expect(y.read.map((b) => b.id)).toEqual([recent.id, old.id])
		expect(y.years).toEqual([YEAR - 2, YEAR])
		expect((await year(`?year=${YEAR - 2}`)).read.map((b) => b.id)).toEqual([before.id])
	})
})

describe('pace', () => {
	test('is how many books ahead of an even pace through the year', () => {
		const july = new Date(2026, 6, 2)
		expect(pace(10, 20, july)).toBe(0)
		expect(pace(13, 20, july)).toBe(3)
		expect(pace(7, 20, july)).toBe(-3)
	})

	test('reads as words', () => {
		const july = new Date(2026, 6, 2)
		expect(paceLabel(10, 20, july)).toBe('On pace')
		expect(paceLabel(11, 20, july)).toBe('1 ahead of pace')
		expect(paceLabel(7, 20, july)).toBe('3 behind pace')
		expect(paceLabel(20, 20, july)).toBe('Goal reached')
	})
})

describe('year figures', () => {
	const book = (dateRead: string, rating?: number) => ({ dateRead, rating }) as Book

	test('books by month, January first', () => {
		const months = byMonth([book('2026-01-03'), book('2026-01-20'), book('2026-12-31')])
		expect(months).toHaveLength(12)
		expect(months[0]).toBe(2)
		expect(months[11]).toBe(1)
		expect(months.reduce((a, b) => a + b)).toBe(3)
	})

	test('average stars, to one place, ignoring books with none', () => {
		expect(averageRating([book('2026-01-01', 4), book('2026-01-01', 5), book('2026-01-01')])).toBe(4.5)
		expect(averageRating([book('2026-01-01')])).toBeNull()
	})
})

describe('top bar', () => {
	const cookies = (theme?: string) => ({ get: (name: string) => (name === 'theme' ? theme : undefined) })
	const bar = (theme?: string) => layout({ cookies: cookies(theme), locals: ctx.locals } as never) as Promise<{ theme: string; counts: Record<string, number> }>

	test('passes the saved theme to the page', async () => {
		expect((await bar('light')).theme).toBe('light')
		expect((await bar()).theme).toBe('system')
	})

	test('counts the books being read, the shelf, and the year against its goal', async () => {
		await add({ status: 'reading' })
		await add({ status: 'planned' })
		await add({ status: 'read', dateRead: `${YEAR}-02-01` })
		await add({ status: 'read', dateRead: `${YEAR - 1}-02-01` })
		await setGoal(ctx.app.db!, YEAR, 12)
		expect((await bar()).counts).toEqual({ reading: 1, shelf: 4, read: 1, goal: 12 })
	})
})
