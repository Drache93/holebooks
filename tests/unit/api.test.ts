import { describe, test, expect } from 'vitest'
import { isHttpError } from '@sveltejs/kit'
import { GET as search } from '../../src/routes/api/books/search/+server.ts'
import { GET as cover } from '../../src/routes/api/books/[id]/cover/+server.ts'
import { createBook } from '../../src/lib/server/books.ts'
import { toCandidate } from '../../src/lib/server/openlibrary.ts'
import { useApp, stubFetch, thrown } from './helpers.ts'

const ctx = useApp()

function get(handler: typeof search | typeof cover, url: string, params: Record<string, string> = {}) {
	return handler({ url: new URL(url, 'http://holebooks.test'), params, locals: ctx.locals } as never)
}

describe('search', () => {
	test('asks Open Library and maps what comes back', async () => {
		const calls = stubFetch(() =>
			Response.json({
				docs: [
					{ title: 'Dune', author_name: ['Frank Herbert', 'X'], isbn: ['9780441013593'], number_of_pages_median: 604, subject: ['Science fiction'], cover_i: 42 },
					{ title: 'No cover', isbn: ['123'] },
					{}
				]
			})
		)
		const res = await get(search, '/api/books/search?q=dune%20herbert')
		expect(calls[0]).toMatch(/^https:\/\/openlibrary\.org\/search\.json\?q=dune%20herbert&limit=12&/)
		expect(await res.json()).toEqual([
			{ title: 'Dune', author: 'Frank Herbert', isbn: '9780441013593', totalPages: 604, genre: 'Science fiction', coverUrl: 'https://covers.openlibrary.org/b/id/42-M.jpg' },
			{ title: 'No cover', author: '', isbn: '123', coverUrl: 'https://covers.openlibrary.org/b/isbn/123-M.jpg?default=false' },
			{ title: '', author: '' }
		])
	})

	test('a reply without docs is no results', async () => {
		stubFetch(() => Response.json({}))
		expect(await (await get(search, '/api/books/search?q=x')).json()).toEqual([])
	})

	test('the Open Library address can be swapped, for the end-to-end tests', async () => {
		process.env.HOLEBOOKS_OPENLIBRARY_URL = 'http://localhost:9'
		try {
			const calls = stubFetch(() => Response.json({ docs: [{ cover_i: 7 }] }))
			const [found] = await (await get(search, '/api/books/search?q=x')).json()
			expect(calls[0]).toMatch(/^http:\/\/localhost:9\/search\.json/)
			expect(found.coverUrl).toBe('http://localhost:9/b/id/7-M.jpg')
		} finally {
			delete process.env.HOLEBOOKS_OPENLIBRARY_URL
		}
	})

	test('an empty query is a 400', async () => {
		expect(isHttpError(await thrown(() => get(search, '/api/books/search?q=%20')), 400)).toBe(true)
	})

	test('Open Library down or erroring is a 502', async () => {
		stubFetch(() => {
			throw new Error('offline')
		})
		expect(isHttpError(await thrown(() => get(search, '/api/books/search?q=x')), 502)).toBe(true)
		stubFetch(() => new Response('', { status: 500 }))
		expect(isHttpError(await thrown(() => get(search, '/api/books/search?q=x')), 502)).toBe(true)
	})

	test('covers come from the cover id first, then the ISBN', () => {
		expect(toCandidate({ cover_i: 1, isbn: ['2'] }, 'https://c').coverUrl).toBe('https://c/b/id/1-M.jpg')
		expect(toCandidate({ isbn: ['2'] }, 'https://c').coverUrl).toBe('https://c/b/isbn/2-M.jpg?default=false')
	})
})

describe('cover', () => {
	test('serves the kept cover, cached for a year', async () => {
		stubFetch(() => new Response(new Uint8Array([9, 8, 7]), { headers: { 'content-type': 'image/png' } }))
		const book = await createBook(ctx.app.db!, { title: 't', author: 'a', status: 'planned', progress: 0, coverUrl: 'https://covers.test/1.png' })
		const res = await get(cover, `/api/books/${book.id}/cover`, { id: book.id })
		expect(res.status).toBe(200)
		expect(res.headers.get('content-type')).toBe('image/png')
		expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable')
		expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([9, 8, 7])
	})

	test('a book without a kept cover is a 404', async () => {
		const book = await createBook(ctx.app.db!, { title: 't', author: 'a', status: 'planned', progress: 0 })
		expect(isHttpError(await thrown(() => get(cover, `/api/books/${book.id}/cover`, { id: book.id })), 404)).toBe(true)
	})
})
