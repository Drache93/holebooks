import { describe, test, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { GET as exportFile } from '../../src/routes/api/library/+server.ts'
import { load, actions } from '../../src/routes/library/+page.server.ts'
import { createBook, getAllBooks, getCoverImage, putCover } from '../../src/lib/server/books.ts'
import { useApp, form, stubFetch } from './helpers.ts'

const ctx = useApp()

async function exported() {
	const res = await exportFile({ locals: ctx.locals } as never)
	return { res, file: JSON.parse(await res.text()) }
}

function importForm(fields: Record<string, string>) {
	return actions.import({ request: form(fields), locals: ctx.locals } as never)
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
		expect(await load({ locals: ctx.locals } as never)).toEqual({ count: 1 })
	})

	test('restores an export, covers included, and updates a book already there', async () => {
		const dune = await createBook(ctx.app.db!, { title: 'Dune', author: 'Frank Herbert', status: 'planned', progress: 0 })
		await putCover(ctx.app.db!, dune.id, new Uint8Array([1, 2, 3]), 'image/jpeg')
		const { file } = await exported()
		file.books[0].status = 'read'
		file.books.push({ title: 'Piranesi', author: 'Susanna Clarke', status: 'planned', progress: 0 })

		expect(await importForm({ text: JSON.stringify(file) })).toEqual({ imported: true, added: 1, updated: 1 })
		const books = await getAllBooks(ctx.app.db!)
		expect(books.map((b) => b.title).sort()).toEqual(['Dune', 'Piranesi'])
		expect(books.find((b) => b.title === 'Dune')?.status).toBe('read')
		expect((await getCoverImage(ctx.app.db!, dune.id))?.data).toEqual(Buffer.from([1, 2, 3]))
	})

	test('a photo cover in the file shows, though the book has no cover address', async () => {
		const text = JSON.stringify([{ title: 'Bloody Dangerous', author: 'Jack Bryan', cover: { contentType: 'image/jpeg', data: 'AQID' } }])
		await importForm({ text })
		const [book] = await getAllBooks(ctx.app.db!)
		expect(book.coverUrl).toBeUndefined()
		expect(book.coverVersion).toBeGreaterThan(0)
	})

	test('replace empties the shelf first', async () => {
		await createBook(ctx.app.db!, { title: 'Dune', author: 'Frank Herbert', status: 'planned', progress: 0 })
		const text = JSON.stringify([{ title: 'Piranesi', author: 'Susanna Clarke' }])
		expect(await importForm({ text, replace: 'on' })).toEqual({ imported: true, added: 1, updated: 0 })
		expect((await getAllBooks(ctx.app.db!)).map((b) => b.title)).toEqual(['Piranesi'])
	})

	test('a cover named by URL is fetched after the import', async () => {
		const calls = stubFetch(() => new Response(new Uint8Array([9]), { headers: { 'content-type': 'image/png' } }))
		const text = JSON.stringify([{ title: 'Piranesi', author: 'Susanna Clarke', coverUrl: 'https://covers.test/p.png' }])
		await importForm({ text })
		await expect.poll(() => calls).toEqual(['https://covers.test/p.png'])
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
			const res = await (actions.import as (e: unknown) => Promise<unknown>)({ request, locals: ctx.locals })
			expect(res).toEqual({ imported: true, added: 17, updated: 0 })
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
