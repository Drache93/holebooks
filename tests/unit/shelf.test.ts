import { describe, test, expect, vi } from 'vitest'
import { isActionFailure, isRedirect } from '@sveltejs/kit'
import { load } from '../../src/routes/+page.server.ts'
import { actions } from '../../src/routes/add/+page.server.ts'
import { createBook, getAllBooks, getBook, computeYearStats } from '../../src/lib/server/books.ts'
import type { Book } from '../../src/lib/types.ts'
import { useApp, form, thrown, stubFetch } from './helpers.ts'

const ctx = useApp()

type Shelf = {
	reading: Book[]
	read: Book[]
	planned: Book[]
	stats: ReturnType<typeof computeYearStats>
	year: number
	years: number[]
	toast: string | null
}

async function shelf(query = ''): Promise<Shelf> {
	return (await load({ locals: ctx.locals, url: new URL(`http://holebooks.test/${query}`) } as never)) as Shelf
}

function add(fields: Partial<Book>) {
	return createBook(ctx.app.db!, { title: 't', author: 'a', status: 'planned', progress: 0, ...fields })
}

function addForm(fields: Record<string, string | number>) {
	return actions.default({ request: form(fields), locals: ctx.locals } as never)
}

const year = new Date().getFullYear()

describe('shelf', () => {
	test('groups books into reading, read this year and planned', async () => {
		await add({ title: 'Now', status: 'reading' })
		await add({ title: 'Done', status: 'read', progress: 100, dateRead: `${year}-01-02` })
		await add({ title: 'Last year', status: 'read', progress: 100, dateRead: `${year - 1}-06-01` })
		await add({ title: 'Next', status: 'planned' })
		const s = await shelf()
		expect(s.reading.map((b) => b.title)).toEqual(['Now'])
		expect(s.read.map((b) => b.title)).toEqual(['Done'])
		expect(s.planned.map((b) => b.title)).toEqual(['Next'])
		expect(s.year).toBe(year)
	})

	test('?year= shows that year, and every year with a finished book is offered', async () => {
		await add({ title: 'Old', status: 'read', progress: 100, dateRead: '2019-05-05' })
		const s = await shelf('?year=2019')
		expect(s.read.map((b) => b.title)).toEqual(['Old'])
		expect(s.stats.year).toBe(2019)
		expect(s.years).toEqual([2019, year])
	})

	test('a nonsense year falls back to this year', async () => {
		expect((await shelf('?year=soon')).year).toBe(year)
	})

	test('an empty library is an empty shelf, not an error', async () => {
		const s = await shelf()
		expect([s.reading, s.read, s.planned]).toEqual([[], [], []])
		expect(s.years).toEqual([year])
	})
})

describe('year stats', () => {
	const books = [
		{ status: 'read', dateRead: '2026-02-01', pagesRead: 100, totalPages: 300 },
		{ status: 'read', dateRead: '2026-03-01', totalPages: 250 },
		{ status: 'read', dateRead: '2026-04-01' },
		{ status: 'read', dateRead: '2025-12-31', totalPages: 999 },
		{ status: 'reading' },
		{ status: 'planned' },
		{ status: 'planned' }
	] as Book[]

	test('counts the year, falling back from pages read to the page count', () => {
		expect(computeYearStats(books, 2026)).toEqual({
			year: 2026,
			read: 3,
			reading: 1,
			planned: 2,
			pagesRead: 350,
			goal: 20
		})
	})

	test('defaults to this year', () => {
		vi.useFakeTimers({ toFake: ['Date'] })
		vi.setSystemTime(new Date('2025-07-01'))
		expect(computeYearStats(books).read).toBe(1)
	})
})

describe('add a book', () => {
	test('adds it and opens its page', async () => {
		const err = await thrown(() =>
			addForm({ title: ' Ulysses ', author: 'James Joyce', status: 'planned', totalPages: 730, genre: 'Modernist', isbn: '', coverUrl: '' })
		)
		expect(isRedirect(err)).toBe(true)
		const location = (err as { location: string }).location
		expect(location).toMatch(/^\/book\/[\w-]+$/)
		const book = await getBook(ctx.app.db!, location.split('/').pop()!)
		expect(book).toMatchObject({ title: 'Ulysses', author: 'James Joyce', status: 'planned', progress: 0, totalPages: 730, genre: 'Modernist' })
		expect(book?.isbn).toBeUndefined()
	})

	test('fetches and keeps the cover it was given', async () => {
		const calls = stubFetch(() => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/jpeg' } }))
		await thrown(() => addForm({ title: 'T', author: 'A', coverUrl: 'https://covers.test/1.jpg' }))
		expect(calls).toEqual(['https://covers.test/1.jpg'])
	})

	test('title and author are required, and the status must be known', async () => {
		for (const [fields, message] of [
			[{ title: '', author: 'A' }, 'Title is required'],
			[{ title: 'T', author: '  ' }, 'Author is required'],
			[{ title: 'T', author: 'A', status: 'abandoned' }, 'Invalid status']
		] as const) {
			const res = await addForm(fields)
			expect(isActionFailure(res) && res.status).toBe(400)
			expect(isActionFailure(res) && res.data).toEqual({ error: message })
		}
		expect(await getAllBooks(ctx.app.db!)).toEqual([])
	})

	test('"Already read" adds it at 100%', async () => {
		const err = await thrown(() => addForm({ title: 'T', author: 'A', status: 'read' }))
		const book = await getBook(ctx.app.db!, (err as { location: string }).location.split('/').pop()!)
		expect(book?.progress).toBe(100)
	})

	test('a book added as "Already read" shows on the shelf', async () => {
		await thrown(() => addForm({ title: 'Vanished', author: 'A', status: 'read' }))
		const s = await shelf()
		expect([...s.reading, ...s.read, ...s.planned].map((b) => b.title)).toContain('Vanished')
	})

	test('"Already read" takes the finish date given, and counts its pages', async () => {
		const err = await thrown(() => addForm({ title: 'T', author: 'A', status: 'read', totalPages: 300, dateRead: '2024-03-03' }))
		const book = await getBook(ctx.app.db!, (err as { location: string }).location.split('/').pop()!)
		expect(book?.dateRead).toBe('2024-03-03')
		expect(book?.pagesRead).toBe(300)
		expect((await shelf('?year=2024')).stats.pagesRead).toBe(300)
	})

	test('a book added as "Currently reading" is started today', async () => {
		const err = await thrown(() => addForm({ title: 'T', author: 'A', status: 'reading' }))
		const book = await getBook(ctx.app.db!, (err as { location: string }).location.split('/').pop()!)
		expect(book?.dateStarted).toBe(new Date().toISOString().slice(0, 10))
	})
})

describe('after an import', () => {
	test('the shelf says what came in', async () => {
		expect((await shelf('?added=17&updated=0')).toast).toBe('Imported 17 books')
		expect((await shelf('?added=1&updated=2')).toast).toBe('Imported 1 book, updated 2')
		expect((await shelf('?added=nonsense')).toast).toBe('Imported 0 books')
	})

	test('and says nothing otherwise', async () => {
		expect((await shelf()).toast).toBe(null)
		expect((await shelf(`?year=${year}`)).toast).toBe(null)
	})
})
