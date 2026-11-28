import { describe, test, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { isRedirect } from '@sveltejs/kit'
import { GET as exportFile } from '../../src/routes/api/library/+server.ts'
import { load, actions } from '../../src/routes/library/+page.server.ts'
import { createBook, getAllBooks, getBook, getCoverImage, putCover } from '../../src/lib/server/books.ts'
import { importLibrary } from '../../src/lib/server/library.ts'
import { useApp, form, stubFetch, thrown } from './helpers.ts'

const picker = vi.hoisted(() => ({
	available: false,
	pick: (() => Promise.resolve(null)) as (types: string[]) => Promise<{ name: string; data: Uint8Array } | null>
}))

vi.mock('holebooks-file-picker', () => ({
	pickerAvailable: () => picker.available,
	pickFile: (types: string[]) => picker.pick(types),
	docs: null
}))

const ctx = useApp()

async function exported() {
	const res = await exportFile({ locals: ctx.locals } as never)
	return { res, file: JSON.parse(await res.text()) }
}

function importForm(fields: Record<string, string>) {
	return actions.import({ request: form(fields), locals: ctx.locals } as never)
}

// Where a successful import sends the user: the shelf, with what came in.
async function imported(action: () => unknown): Promise<string> {
	const err = await thrown(action)
	if (!isRedirect(err)) throw err
	expect(err.status).toBe(303)
	return err.location
}

// Open Library as the tests need it: a search finds `docs`, and every cover
// is one byte.
function openLibrary(docs: object[]) {
	return stubFetch((url) =>
		url.includes('/search.json')
			? Response.json({ docs })
			: new Response(new Uint8Array([7]), { headers: { 'content-type': 'image/jpeg' } })
	)
}

describe('export', () => {
	test('is a download of every book, with its cached cover', async () => {
		const dune = await createBook(ctx.app.db!, { title: 'Dune', author: 'Frank Herbert', status: 'reading', progress: 10 })
		await putCover(ctx.app.db!, dune.id, new Uint8Array([1, 2, 3]), 'image/jpeg')

		const { res, file } = await exported()
		expect(res.headers.get('content-type')).toBe('application/json')
		expect(res.headers.get('content-disposition')).toMatch(/^attachment; filename="holebooks-.+\.json"$/)
		expect(file.books).toHaveLength(1)
		expect(file.books[0]).toMatchObject({ id: dune.id, title: 'Dune', cover: { contentType: 'image/jpeg', data: 'AQID' } })
	})
})

describe('import', () => {
	test('the page counts the books on the shelf', async () => {
		await createBook(ctx.app.db!, { title: 'Dune', author: 'Frank Herbert', status: 'planned', progress: 0 })
		expect(await load({ locals: ctx.locals } as never)).toMatchObject({ count: 1, canPick: false, folder: { path: null, state: 'off' }, zip: null })
	})

	test('restores an export, covers included, and updates a book already there', async () => {
		const dune = await createBook(ctx.app.db!, { title: 'Dune', author: 'Frank Herbert', status: 'planned', progress: 0 })
		await putCover(ctx.app.db!, dune.id, new Uint8Array([1, 2, 3]), 'image/jpeg')
		const { file } = await exported()
		file.books[0].status = 'read'
		file.books.push({ title: 'Piranesi', author: 'Susanna Clarke', status: 'planned', progress: 0 })

		expect(await imported(() => importForm({ text: JSON.stringify(file) }))).toBe('/shelf?added=1&updated=1')
		const books = await getAllBooks(ctx.app.db!)
		expect(books.map((b) => b.title).sort()).toEqual(['Dune', 'Piranesi'])
		expect(books.find((b) => b.title === 'Dune')?.status).toBe('read')
		expect((await getCoverImage(ctx.app.db!, dune.id))?.data).toEqual(Buffer.from([1, 2, 3]))
	})

	test('a photo cover in the file shows, though the book has no cover address', async () => {
		const text = JSON.stringify([{ title: 'Bloody Dangerous', author: 'Jack Bryan', cover: { contentType: 'image/jpeg', data: 'AQID' } }])
		await imported(() => importForm({ text }))
		const [book] = await getAllBooks(ctx.app.db!)
		expect(book.coverUrl).toBeUndefined()
		expect(book.coverVersion).toBeGreaterThan(0)
	})

	test('replace empties the shelf first', async () => {
		await createBook(ctx.app.db!, { title: 'Dune', author: 'Frank Herbert', status: 'planned', progress: 0 })
		const text = JSON.stringify([{ title: 'Piranesi', author: 'Susanna Clarke' }])
		expect(await imported(() => importForm({ text, replace: 'on' }))).toBe('/shelf?added=1&updated=0')
		expect((await getAllBooks(ctx.app.db!)).map((b) => b.title)).toEqual(['Piranesi'])
	})

	test('a cover named by URL is fetched after the import', async () => {
		const calls = stubFetch(() => new Response(new Uint8Array([9]), { headers: { 'content-type': 'image/png' } }))
		const text = JSON.stringify([{ title: 'Piranesi', author: 'Susanna Clarke', coverUrl: 'https://covers.test/p.png' }])
		await imported(() => importForm({ text }))
		await expect.poll(() => calls).toEqual(['https://covers.test/p.png'])
	})

	// Found on a phone: a restore file names no covers, so the shelf showed
	// initials for every book.
	test('a book with no cover gets one from Open Library, by the same author', async () => {
		const calls = openLibrary([
			{ title: 'Piranesi', author_name: ['Someone Else'], cover_i: 1 },
			{ title: 'Piranesi', author_name: ['Susanna Clarke'], cover_i: 2 }
		])
		const db = ctx.app.db!
		const result = await importLibrary(db, [{ title: 'Piranesi', author: 'Susanna Clarke' } as never])
		await result.covers

		expect(calls[0]).toContain('q=Piranesi%20Susanna%20Clarke')
		const [book] = await getAllBooks(db)
		expect(book.coverUrl).toBe('https://covers.openlibrary.org/b/id/2-M.jpg')
		expect((await getCoverImage(db, book.id))?.data).toEqual(Buffer.from([7]))
	})

	test('every book of a restore file is looked up, and one Open Library lacks keeps its initials', async () => {
		const text = readFileSync(new URL('../fixtures/holebooks-restore.json', import.meta.url), 'utf8')
		const asked: string[] = []
		stubFetch((url) => {
			if (!url.includes('/search.json')) return new Response(new Uint8Array([7]))
			const q = new URL(url).searchParams.get('q')!
			asked.push(q)
			return Response.json({ docs: q.startsWith('Empireland') ? [] : [{ title: q, author_name: ['x'], cover_i: 5 }] })
		})
		const result = await importLibrary(ctx.app.db!, JSON.parse(text).books)
		await result.covers

		// Empireland again by title alone, after title and author found nothing.
		expect(asked).toHaveLength(18)
		expect(asked.at(-1)).toBe('Empireland')
		const books = await getAllBooks(ctx.app.db!)
		expect(books.filter((b) => b.coverUrl)).toHaveLength(16)
		expect(books.find((b) => b.title === 'Empireland')?.coverUrl).toBeUndefined()
	})

	test('a book that has a cover is not looked up, and Open Library being down changes nothing', async () => {
		const db = ctx.app.db!
		const dune = await createBook(db, { title: 'Dune', author: 'Frank Herbert', status: 'planned', progress: 0 })
		await putCover(db, dune.id, new Uint8Array([1]), 'image/jpeg')
		const calls = stubFetch(() => new Response(null, { status: 503 }))

		const result = await importLibrary(db, [
			{ id: dune.id, title: 'Dune', author: 'Frank Herbert' },
			{ title: 'Piranesi', author: 'Susanna Clarke' }
		] as never)
		await result.covers

		expect(calls).toHaveLength(1)
		expect(calls[0]).toContain('q=Piranesi')
		expect((await getAllBooks(db)).every((b) => !b.coverUrl)).toBe(true)
		expect((await getBook(db, dune.id))?.title).toBe('Dune')
	})

	test('nothing chosen or pasted, or a file that is not a library, is refused', async () => {
		expect(await importForm({})).toMatchObject({ status: 400, data: { message: 'Choose a library file, or paste one' } })
		expect(await importForm({ text: 'not json' })).toMatchObject({ status: 400 })
	})

	// Found on a phone: the app runs on Bare, which has no File global, and
	// checking `instanceof File` threw before the import began, as a bare 500.
	test('a file restores on a runtime with no File global', async () => {
		const text = readFileSync(new URL('../fixtures/holebooks-restore.json', import.meta.url), 'utf8')
		const body = new FormData()
		body.set('file', new Blob([text]), 'holebooks-restore.json')
		body.set('replace', 'on')
		const request = new Request('http://holebooks.test/', { method: 'POST', body })
		vi.stubGlobal('File', undefined)
		try {
			const go = () => (actions.import as (e: unknown) => Promise<unknown>)({ request, locals: ctx.locals })
			expect(await imported(go)).toBe('/shelf?added=17&updated=0')
		} finally {
			vi.unstubAllGlobals()
		}
		const books = await getAllBooks(ctx.app.db!)
		expect(books).toHaveLength(17)
		const picard = books.find((b) => b.title === 'The Autobiography of Jean-Luc Picard')
		expect(picard).toMatchObject({ status: 'read', rating: 5, dateRead: '2026-10-31', progress: 100 })
	})

	test('an empty file is the same as none', async () => {
		const body = new FormData()
		body.set('file', new Blob([]), 'empty.json')
		const request = new Request('http://holebooks.test/', { method: 'POST', body })
		const res = await (actions.import as (e: unknown) => Promise<unknown>)({ request, locals: ctx.locals })
		expect(res).toMatchObject({ status: 400, data: { message: 'Choose a library file, or paste one' } })
	})

	test('a form that cannot be read, or an import that fails, says why', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})
		const broken = { formData: () => Promise.reject(new Error('stream ended early')) }
		const unread = await (actions.import as (e: unknown) => Promise<unknown>)({ request: broken, locals: ctx.locals })
		expect(unread).toMatchObject({ status: 400, data: { message: 'Couldn’t read the file: stream ended early' } })

		vi.spyOn(ctx.app.db!, 'put').mockRejectedValue(new Error('disk full'))
		const text = JSON.stringify([{ title: 'Piranesi', author: 'Susanna Clarke' }])
		expect(await importForm({ text })).toMatchObject({ status: 500, data: { message: 'The import stopped: disk full' } })
		vi.restoreAllMocks()
	})
})

// The phone's web view has no file chooser, so there the app opens Android's.
describe('import, picked on the phone', () => {
	function pick(fields: Record<string, string> = {}) {
		return actions.pick({ request: form(fields), locals: ctx.locals } as never)
	}

	test('the page offers the chooser only where there is one', async () => {
		picker.available = true
		try {
			expect(await load({ locals: ctx.locals } as never)).toMatchObject({ canPick: true })
		} finally {
			picker.available = false
		}
	})

	test('the file picked is imported, and the chooser is asked for library files', async () => {
		let types: string[] = []
		picker.pick = async (t) => {
			types = t
			const text = JSON.stringify([{ title: 'Piranesi', author: 'Susanna Clarke' }])
			return { name: 'holebooks.json', data: new TextEncoder().encode(text) }
		}
		expect(await imported(() => pick({ replace: 'on' }))).toBe('/shelf?added=1&updated=0')
		expect(types).toContain('application/json')
		expect((await getAllBooks(ctx.app.db!)).map((b) => b.title)).toEqual(['Piranesi'])
	})

	test('backing out of the chooser changes nothing', async () => {
		picker.pick = async () => null
		expect(await pick()).toEqual({ cancelled: true })
		expect(await getAllBooks(ctx.app.db!)).toEqual([])
	})

	test('an empty file, a file that is not a library, or a chooser that fails, says so', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})
		picker.pick = async () => ({ name: 'empty.json', data: new Uint8Array() })
		expect(await pick()).toMatchObject({ status: 400, data: { message: 'empty.json is empty' } })

		picker.pick = async () => ({ name: 'photo.jpg', data: new Uint8Array([0xff, 0xd8]) })
		expect(await pick()).toMatchObject({ status: 400 })

		picker.pick = () => Promise.reject(new Error('No app here can pick files'))
		expect(await pick()).toMatchObject({ status: 500, data: { message: 'Couldn’t open the file: No app here can pick files' } })
		vi.restoreAllMocks()
	})
})
