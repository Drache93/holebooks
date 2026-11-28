// What the app needs from its storage, written once and run by two runners:
// Vitest on Node (tests/unit/store.test.ts, with coverage) and bare-tap on
// Bare (tests/bare/store.ts, on the desktop and on a phone).
//
// The cases only use the library API in src/lib/server/books.ts and an
// opened library from `open()`. When HyperDB gives way to beedrive, books.ts
// and tests/store/open.ts change; these cases stay as they are and say
// whether the new store still does everything the screens rely on.
import type { Book } from '../../src/lib/types.ts'
import type { DB } from '../../src/lib/server/app.ts'
import * as books from '../../src/lib/server/books.ts'

export interface Assert {
	equal(actual: unknown, expected: unknown, message?: string): void
	deepEqual(actual: unknown, expected: unknown, message?: string): void
	ok(value: unknown, message?: string): void
}

export interface Library {
	db: DB
	// Close the library and open it again from the same folder.
	reopen(): Promise<Library>
	close(): Promise<void>
}

export interface Opener {
	// A library in a fresh folder. With seed, it starts with the sample books.
	open(opts?: { seed?: boolean }): Promise<Library>
}

type Case = (t: Assert, opener: Opener) => Promise<void>

const NEW_BOOK: Omit<Book, 'id' | 'dateAdded'> = {
	title: 'Middlemarch',
	author: 'George Eliot',
	status: 'planned',
	progress: 0,
	totalPages: 880,
	genre: 'Classic'
}

// A 1x1 PNG, so cover bytes can be compared exactly.
const PNG = new Uint8Array([
	137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0,
	0, 31, 21, 196, 137
])

async function withFetch<T>(
	respond: (url: string) => Response | Promise<Response>,
	fn: () => Promise<T>
): Promise<T> {
	const g = globalThis as { fetch?: unknown }
	const had = Object.prototype.hasOwnProperty.call(g, 'fetch')
	const before = g.fetch
	g.fetch = (url: string) => respond(String(url))
	try {
		return await fn()
	} finally {
		if (had) g.fetch = before
		else delete g.fetch
	}
}

function pngResponse(): Response {
	return new Response(PNG, { headers: { 'content-type': 'image/png' } })
}

export const cases: Record<string, Case> = {
	async 'a new library is seeded with the sample books once'(t, opener) {
		const lib = await opener.open({ seed: true })
		const first = await books.getAllBooks(lib.db)
		t.equal(first.length, 9, 'nine sample books')
		t.ok(first.some((b) => b.status === 'reading'), 'some are being read')
		t.ok(first.some((b) => b.status === 'read'), 'some are read')
		t.ok(first.some((b) => b.status === 'planned'), 'some are planned')

		await books.deleteBook(lib.db, first[0].id)
		const again = await lib.reopen()
		t.equal((await books.getAllBooks(again.db)).length, 8, 'not seeded again on reopen')
		await again.close()
	},

	async 'creates a book with an id and today as the date added'(t, opener) {
		const lib = await opener.open()
		const book = await books.createBook(lib.db, NEW_BOOK)
		t.ok(book.id.length > 0, 'has an id')
		t.equal(book.dateAdded, new Date().toISOString().slice(0, 10))
		t.deepEqual(clean(await books.getBook(lib.db, book.id)), clean(book))
		await lib.close()
	},

	async 'books outlive the app being closed'(t, opener) {
		const lib = await opener.open()
		const book = await books.createBook(lib.db, NEW_BOOK)
		const again = await lib.reopen()
		const read = await books.getBook(again.db, book.id)
		t.equal(read?.title, 'Middlemarch')
		t.equal(read?.totalPages, 880)
		await again.close()
	},

	async 'lists every book'(t, opener) {
		const lib = await opener.open()
		const a = await books.createBook(lib.db, NEW_BOOK)
		const b = await books.createBook(lib.db, { ...NEW_BOOK, title: 'Persuasion' })
		const ids = (await books.getAllBooks(lib.db)).map((x) => x.id).sort()
		t.deepEqual(ids, [a.id, b.id].sort())
		await lib.close()
	},

	async 'an unknown id is null, not an error'(t, opener) {
		const lib = await opener.open()
		t.equal(await books.getBook(lib.db, 'no-such-book'), null)
		t.equal(await books.updateBook(lib.db, 'no-such-book', { title: 'x' }), null)
		t.equal(await books.deleteBook(lib.db, 'no-such-book'), false)
		t.equal(await books.getCoverImage(lib.db, 'no-such-book'), null)
		await lib.close()
	},

	async 'an update merges into the book and keeps the rest'(t, opener) {
		const lib = await opener.open()
		const book = await books.createBook(lib.db, NEW_BOOK)
		const updated = await books.updateBook(lib.db, book.id, {
			status: 'reading',
			pagesRead: 40,
			progress: 5,
			genre: undefined
		})
		t.equal(updated?.status, 'reading')
		t.equal(updated?.genre, 'Classic', 'undefined in a patch leaves the field alone')
		const read = await books.getBook(lib.db, book.id)
		t.equal(read?.pagesRead, 40)
		t.equal(read?.title, 'Middlemarch')
		t.equal(read?.dateAdded, book.dateAdded)
		await lib.close()
	},

	async 'null in an update clears the field'(t, opener) {
		const lib = await opener.open()
		const book = await books.createBook(lib.db, { ...NEW_BOOK, notes: 'old', genre: 'Classic' })
		const patch = { notes: null, genre: null, totalPages: null } as unknown as Partial<Book>
		await books.updateBook(lib.db, book.id, patch)
		const again = await lib.reopen()
		const read = await books.getBook(again.db, book.id)
		t.equal(read?.notes, undefined)
		t.equal(read?.genre, undefined)
		t.equal(read?.totalPages, undefined)
		t.equal(read?.title, 'Middlemarch', 'the rest is kept')
		await again.close()
	},

	async 'every optional field round-trips'(t, opener) {
		const lib = await opener.open()
		const full: Omit<Book, 'id' | 'dateAdded'> = {
			title: 'Full',
			author: 'Every Field',
			status: 'read',
			progress: 100,
			pagesRead: 120,
			totalPages: 120,
			dateRead: '2026-05-01',
			dateStarted: '2026-04-01',
			genre: 'Test',
			rating: 3,
			notes: 'Ünïcødé notes, with "quotes" and\nnew lines',
			isbn: '9780141439549'
		}
		const book = await books.createBook(lib.db, full)
		const again = await lib.reopen()
		t.deepEqual(clean(await books.getBook(again.db, book.id)), {
			...full,
			id: book.id,
			dateAdded: book.dateAdded
		})
		await again.close()
	},

	async 'null in an update clears the field'(t, opener) {
		const lib = await opener.open()
		const book = await books.createBook(lib.db, { ...NEW_BOOK, notes: 'Long' })
		const updated = await books.updateBook(lib.db, book.id, { notes: null, genre: null })
		t.equal(updated?.notes, undefined)
		t.equal(updated?.genre, undefined)
		t.equal(updated?.title, 'Middlemarch', 'the rest stays')
		const again = await lib.reopen()
		t.equal((await books.getBook(again.db, book.id))?.notes, undefined, 'and stays cleared')
		await again.close()
	},

	async 'deleting a book deletes its cover'(t, opener) {
		const lib = await opener.open()
		const book = await withFetch(pngResponse, () =>
			books.createBook(lib.db, { ...NEW_BOOK, coverUrl: 'https://covers.test/b/id/2-M.jpg' })
		)
		t.ok(await books.getCoverImage(lib.db, book.id), 'has a cover')
		await books.deleteBook(lib.db, book.id)
		t.equal(await books.getCoverImage(lib.db, book.id), null)
		await lib.close()
	},

	async 'deleting removes the book'(t, opener) {
		const lib = await opener.open()
		const book = await books.createBook(lib.db, NEW_BOOK)
		t.equal(await books.deleteBook(lib.db, book.id), true)
		t.equal(await books.getBook(lib.db, book.id), null)
		t.equal((await books.getAllBooks(lib.db)).length, 0)
		await lib.close()
	},

	async 'a cover is fetched once and kept with the book'(t, opener) {
		const lib = await opener.open()
		const asked: string[] = []
		const book = await withFetch(
			(url) => {
				asked.push(url)
				return pngResponse()
			},
			() => books.createBook(lib.db, { ...NEW_BOOK, coverUrl: 'https://covers.test/b/id/1-M.jpg' })
		)
		t.deepEqual(asked, ['https://covers.test/b/id/1-M.jpg'])

		const again = await lib.reopen()
		const cover = await books.getCoverImage(again.db, book.id)
		t.equal(cover?.contentType, 'image/png')
		t.deepEqual(Array.from(cover?.data ?? []), Array.from(PNG))
		await again.close()
	},

	async 'a cover that fails to download leaves the book without one'(t, opener) {
		const lib = await opener.open()
		const book = await withFetch(
			() => new Response('nope', { status: 404 }),
			() => books.createBook(lib.db, { ...NEW_BOOK, coverUrl: 'https://covers.test/missing.jpg' })
		)
		t.ok(await books.getBook(lib.db, book.id), 'the book is still added')
		t.equal(await books.getCoverImage(lib.db, book.id), null)

		const offline = await withFetch(
			() => {
				throw new Error('offline')
			},
			() => books.createBook(lib.db, { ...NEW_BOOK, coverUrl: 'https://covers.test/x.jpg' })
		)
		t.ok(await books.getBook(lib.db, offline.id), 'and when offline')
		await lib.close()
	},

	async 'covers missing at start are fetched for books that have a cover url'(t, opener) {
		const lib = await opener.open()
		const book = await withFetch(
			() => new Response('later', { status: 503 }),
			() => books.createBook(lib.db, { ...NEW_BOOK, coverUrl: 'https://covers.test/later.jpg' })
		)
		t.equal(await books.getCoverImage(lib.db, book.id), null)
		await withFetch(pngResponse, () => books.migrateCoverImages(lib.db))
		t.equal((await books.getCoverImage(lib.db, book.id))?.contentType, 'image/png')
		await lib.close()
	}
}

// Books come back with absent fields as undefined; compare what is set.
function clean(o: object | null): object | null {
	if (!o) return o
	return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined))
}
