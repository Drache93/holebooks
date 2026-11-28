import { describe, test, expect, vi } from 'vitest'
import { isActionFailure, isHttpError } from '@sveltejs/kit'
import { load, actions } from '../../src/routes/book/[id]/+page.server.ts'
import { createBook, getBook, getAllBooks, computeYearStats } from '../../src/lib/server/books.ts'
import type { Book } from '../../src/lib/types.ts'
import { useApp, form, thrown } from './helpers.ts'

const ctx = useApp()

type Action = keyof typeof actions

async function add(fields: Partial<Book> = {}) {
	return createBook(ctx.app.db!, {
		title: 'Stoner',
		author: 'John Williams',
		status: 'reading',
		progress: 0,
		totalPages: 200,
		...fields
	})
}

// Runs a form action the way SvelteKit does for a POST to ?/name.
function act(name: Action, id: string, fields: Record<string, string | number> = {}) {
	const event = { params: { id }, request: form(fields), locals: ctx.locals }
	return (actions[name] as (e: unknown) => Promise<unknown>)(event)
}

function today() {
	return new Date().toISOString().slice(0, 10)
}

async function reread(id: string) {
	return (await getBook(ctx.app.db!, id))!
}

describe('book page load', () => {
	test('returns the book', async () => {
		const book = await add()
		const data = (await load({ params: { id: book.id }, locals: ctx.locals } as never)) as {
			book: Book
		}
		expect(data.book.title).toBe('Stoner')
	})

	test('an unknown book is a 404', async () => {
		const err = await thrown(() => load({ params: { id: 'nope' }, locals: ctx.locals } as never))
		expect(isHttpError(err, 404)).toBe(true)
	})
})

describe('updateProgress', () => {
	test('pages read set the percentage', async () => {
		const book = await add()
		expect(await act('updateProgress', book.id, { pagesRead: 50 })).toEqual({ ok: true })
		const after = await reread(book.id)
		expect(after.pagesRead).toBe(50)
		expect(after.progress).toBe(25)
	})

	test('the percentage rounds and never passes 100', async () => {
		const book = await add({ totalPages: 3 })
		await act('updateProgress', book.id, { pagesRead: 1 })
		expect((await reread(book.id)).progress).toBe(33)
		await act('updateProgress', book.id, { pagesRead: 10 })
		expect((await reread(book.id)).progress).toBe(100)
	})

	test('without a page count, the percentage stays 0', async () => {
		const book = await add({ totalPages: undefined })
		await act('updateProgress', book.id, { pagesRead: 40 })
		const after = await reread(book.id)
		expect(after.pagesRead).toBe(40)
		expect(after.progress).toBe(0)
	})

	test('a percentage can be set directly, clamped to 0..100', async () => {
		const book = await add()
		await act('updateProgress', book.id, { progressPct: 140 })
		expect((await reread(book.id)).progress).toBe(100)
		await act('updateProgress', book.id, { progressPct: -5 })
		expect((await reread(book.id)).progress).toBe(0)
	})

	test('negative or non-numeric pages are refused', async () => {
		const book = await add()
		for (const pagesRead of [-1, 'lots']) {
			const res = await act('updateProgress', book.id, { pagesRead })
			expect(isActionFailure(res) && res.status).toBe(400)
		}
	})

	test('an unknown book is a 404 failure', async () => {
		const res = await act('updateProgress', 'nope', { pagesRead: 1 })
		expect(isActionFailure(res) && res.status).toBe(404)
	})

	test('pages read cannot pass the page count', async () => {
		const book = await add()
		await act('updateProgress', book.id, { pagesRead: 250 })
		expect((await reread(book.id)).pagesRead).toBeLessThanOrEqual(200)
	})
})

describe('startReading and stopReading', () => {
	test('start moves a planned book to reading, from page 0, started today', async () => {
		const book = await add({ status: 'planned' })
		await act('startReading', book.id)
		const after = await reread(book.id)
		expect(after.status).toBe('reading')
		expect(after.progress).toBe(0)
		expect(after.pagesRead ?? 0).toBe(0)
		expect(after.dateStarted).toBe(today())
	})

	test('stop moves it back to want to read', async () => {
		const book = await add({ pagesRead: 80, progress: 40 })
		await act('stopReading', book.id)
		expect((await reread(book.id)).status).toBe('planned')
	})

	test('a finished book started again begins at page 0', async () => {
		const book = await add({ status: 'read', progress: 100, pagesRead: 200, dateRead: '2026-01-01' })
		await act('startReading', book.id)
		const after = await reread(book.id)
		expect(after.status).toBe('reading')
		expect(after.pagesRead ?? 0).toBe(0)
		expect(after.progress).toBe(0)
	})

	test('starting an unknown book is a 404 failure', async () => {
		const res = await act('startReading', 'nope')
		expect(isActionFailure(res) && res.status).toBe(404)
	})

	test('stopping keeps the page you got to', async () => {
		const book = await add({ pagesRead: 80, progress: 40 })
		await act('stopReading', book.id)
		await act('startReading', book.id)
		expect((await reread(book.id)).pagesRead).toBe(80)
	})
})

describe('markRead', () => {
	test('finishes the book today, with the rating given', async () => {
		const book = await add()
		await act('markRead', book.id, { rating: 4 })
		const after = await reread(book.id)
		expect(after.status).toBe('read')
		expect(after.progress).toBe(100)
		expect(after.rating).toBe(4)
		expect(after.dateRead).toBe(today())
	})

	test('a line written on finishing goes after the notes the book has', async () => {
		const book = await add({ notes: 'Bought in Sofia.' })
		await act('markRead', book.id, { notes: '  A quiet, sad book.  ' })
		expect((await reread(book.id)).notes).toBe('Bought in Sofia.\n\nA quiet, sad book.')

		const bare = await add()
		await act('markRead', bare.id, { notes: 'Short.' })
		expect((await reread(bare.id)).notes).toBe('Short.')
	})

	test('finishing an unknown book is a 404 failure', async () => {
		const res = await act('markRead', 'nope')
		expect(isActionFailure(res) && res.status).toBe(404)
	})

	test('a book without a page count keeps the pages it had', async () => {
		const book = await add({ totalPages: undefined, pagesRead: 30 })
		await act('markRead', book.id)
		expect((await reread(book.id)).pagesRead).toBe(30)
	})

	test('takes another finish date, and no rating', async () => {
		const book = await add()
		await act('markRead', book.id, { dateRead: '2026-03-04' })
		const after = await reread(book.id)
		expect(after.dateRead).toBe('2026-03-04')
		expect(after.rating).toBeUndefined()
	})

	test('a finished book counts all its pages in the year', async () => {
		const book = await add({ pagesRead: 120, progress: 60 })
		await act('markRead', book.id)
		const stats = computeYearStats(await getAllBooks(ctx.app.db!))
		expect(stats.pagesRead).toBe(200)
		expect((await reread(book.id)).pagesRead).toBe(200)
	})
})

describe('saveNotes', () => {
	test('saves notes', async () => {
		const book = await add()
		await act('saveNotes', book.id, { notes: 'Quietly devastating.' })
		expect((await reread(book.id)).notes).toBe('Quietly devastating.')
	})

	test('saving an empty box clears the notes', async () => {
		const book = await add({ notes: 'old' })
		await act('saveNotes', book.id, { notes: '' })
		expect((await reread(book.id)).notes).toBeUndefined()
	})
})

describe('setRating', () => {
	test('saves 1 to 5 stars', async () => {
		const book = await add({ status: 'read', progress: 100 })
		await act('setRating', book.id, { rating: 5 })
		expect((await reread(book.id)).rating).toBe(5)
	})

	test('refuses 0 and 6', async () => {
		const book = await add()
		for (const rating of [0, 6]) {
			const res = await act('setRating', book.id, { rating })
			expect(isActionFailure(res) && res.status).toBe(400)
		}
	})

	test('refuses a rating that is not a number', async () => {
		const book = await add()
		const res = await act('setRating', book.id, { rating: 'great' })
		expect(isActionFailure(res) && res.status).toBe(400)
	})
})

describe('editDetails', () => {
	test('changes title, author, genre and pages', async () => {
		const book = await add()
		await act('editDetails', book.id, {
			title: ' Augustus ',
			author: 'John Williams',
			genre: 'Historical',
			totalPages: 320
		})
		const after = await reread(book.id)
		expect(after.title).toBe('Augustus')
		expect(after.genre).toBe('Historical')
		expect(after.totalPages).toBe(320)
	})

	test('clearing the page count removes it', async () => {
		const book = await add()
		await act('editDetails', book.id, { title: 'Stoner', author: 'John Williams', totalPages: '' })
		expect((await reread(book.id)).totalPages).toBeUndefined()
	})

	test('a finished book\'s finish date can be changed', async () => {
		const book = await add({ status: 'read', progress: 100, dateRead: '2026-05-05' })
		await act('editDetails', book.id, { title: 'Stoner', author: 'John Williams', dateRead: '2025-12-31' })
		expect((await reread(book.id)).dateRead).toBe('2025-12-31')
	})

	test('a negative page count is refused', async () => {
		const book = await add()
		const res = await act('editDetails', book.id, { title: 'Stoner', author: 'John Williams', totalPages: -3 })
		expect(isActionFailure(res) && res.status).toBe(400)
	})

	test('title and author are required', async () => {
		const book = await add()
		const res = await act('editDetails', book.id, { title: '', author: 'x' })
		expect(isActionFailure(res) && res.status).toBe(400)
		expect((await reread(book.id)).title).toBe('Stoner')
	})

	test('clearing the genre removes it', async () => {
		const book = await add({ genre: 'Wrong' })
		await act('editDetails', book.id, { title: 'Stoner', author: 'John Williams', genre: '' })
		expect((await reread(book.id)).genre).toBeUndefined()
	})
})

describe('delete', () => {
	test('removes the book, and its page is then a 404', async () => {
		const book = await add()
		expect(await act('delete', book.id)).toEqual({ deleted: true })
		expect(await getBook(ctx.app.db!, book.id)).toBeNull()
		const err = await thrown(() => load({ params: { id: book.id }, locals: ctx.locals } as never))
		expect(isHttpError(err, 404)).toBe(true)
	})
})

describe('storage failures surface as a 500 with the reason', () => {
	for (const name of ['startReading', 'stopReading', 'markRead', 'saveNotes', 'setRating', 'editDetails', 'delete', 'updateProgress'] as Action[]) {
		test(name, async () => {
			const book = await add()
			vi.spyOn(ctx.app.db!, 'patch').mockRejectedValue(new Error('disk full'))
			vi.spyOn(ctx.app.db!, 'del').mockRejectedValue(new Error('disk full'))
			vi.spyOn(console, 'error').mockImplementation(() => {})
			const res = await act(name, book.id, { rating: 3, title: 't', author: 'a', pagesRead: 1, notes: 'n' })
			expect(isActionFailure(res) && res.status).toBe(500)
			expect(isActionFailure(res) && res.data).toEqual({ message: 'disk full' })
			vi.restoreAllMocks()
		})
	}
})
