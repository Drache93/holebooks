// Covers for books already on the shelf: looked up when the app opens, and
// from the library screen. Found on a phone: books imported before imports
// looked covers up kept their initials.
import { test, expect, beforeEach, afterEach, vi } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import HolebooksApp from '../../src/lib/server/app.ts'
import { createBook, getBook, getCoverImage, setCover, updateBook } from '../../src/lib/server/books.ts'
import { actions } from '../../src/routes/library/+page.server.ts'
import { coversMessage } from '../../src/lib/library.ts'
import { form, stubFetch } from './helpers.ts'

let dir: string
let app: HolebooksApp

beforeEach(async () => {
	dir = await mkdtemp(join(tmpdir(), 'holebooks-covers-'))
	app = await open({ lookups: false })
})

afterEach(async () => {
	await app.close()
	await rm(dir, { recursive: true, force: true })
})

async function open(opts: { lookups?: boolean } = {}) {
	const next = new HolebooksApp(dir, { seed: false, ...opts })
	await next.ready()
	return next
}

function book(title: string, author = 'Somebody') {
	return createBook(app.db!, { title, author, status: 'planned', progress: 0 })
}

// Open Library with a cover for every title but those listed, and the
// searches it was asked for.
function openLibrary(without: string[] = []) {
	const asked: string[] = []
	stubFetch((url) => {
		if (!url.includes('/search.json')) return new Response(new Uint8Array([7]), { headers: { 'content-type': 'image/jpeg' } })
		const q = new URL(url).searchParams.get('q')!
		asked.push(q)
		const docs = without.some((t) => q.startsWith(t)) ? [] : [{ title: q, author_name: ['Somebody'], cover_i: asked.length }]
		return Response.json({ docs })
	})
	return asked
}

test('opening the app finds covers for books with none', async () => {
	const dune = await book('Dune')
	await app.close()
	openLibrary()
	app = await open()
	await expect.poll(async () => (await getBook(app.db!, dune.id))?.coverUrl).toMatch(/\/b\/id\/1-M\.jpg$/)
	await expect.poll(async () => (await getCoverImage(app.db!, dune.id))?.data).toEqual(Buffer.from([7]))
})

test('a book with a photo, or with a cover link, is not looked up', async () => {
	const photo = await book('With a photo')
	await setCover(app.db!, photo.id, new Uint8Array([1]), 'image/jpeg')
	await createBook(app.db!, { title: 'Linked', author: 'x', status: 'planned', progress: 0, coverUrl: 'https://covers.test/l.jpg' })
	await book('Bare')
	const asked = openLibrary()

	expect(await app.findMissingCovers()).toEqual({ found: 1, missing: [], failed: 0 })
	expect(asked).toEqual(['Bare Somebody'])
	expect((await getCoverImage(app.db!, photo.id))?.data).toEqual(Buffer.from([1]))
})

test('a book Open Library has no cover for is left alone for a month, unless asked', async () => {
	vi.useFakeTimers({ toFake: ['Date'] })
	const odd = await book('Obscure')
	const asked = openLibrary(['Obscure'])

	expect(await app.findMissingCovers()).toEqual({ found: 0, missing: [odd.id], failed: 0 })
	expect(asked, 'by title and author, then title alone').toEqual(['Obscure Somebody', 'Obscure'])
	expect(await app.findMissingCovers()).toEqual({ found: 0, missing: [], failed: 0 })
	expect(asked, 'remembered').toHaveLength(2)

	await app.close()
	app = await open({ lookups: false })
	await app.findMissingCovers()
	expect(asked, 'remembered across a restart').toHaveLength(2)

	await app.findMissingCovers({ retry: true })
	expect(asked, 'Find missing covers asks again').toHaveLength(4)

	vi.setSystemTime(Date.now() + 31 * 24 * 60 * 60 * 1000)
	await app.findMissingCovers()
	expect(asked, 'a month on').toHaveLength(6)
})

test('a search that fails is tried again next time', async () => {
	await book('Dune')
	stubFetch(() => new Response(null, { status: 503 }))
	expect(await app.findMissingCovers()).toEqual({ found: 0, missing: [], failed: 1 })
	const asked = openLibrary()
	expect(await app.findMissingCovers()).toMatchObject({ found: 1 })
	expect(asked).toHaveLength(1)
})

test('Find missing covers on the library screen says what it found', async () => {
	await book('Dune')
	await book('Obscure')
	openLibrary(['Obscure'])
	const res = await actions.covers({ request: form(), locals: { app } } as never)
	expect(res).toEqual({ covers: 'Found 1 cover. Open Library has none for 1 book.' })
})

test('the message covers each outcome', () => {
	expect(coversMessage({ found: 0, missing: 0, failed: 0 })).toBe('Every book already has a cover.')
	expect(coversMessage({ found: 12, missing: 0, failed: 0 })).toBe('Found 12 covers.')
	expect(coversMessage({ found: 0, missing: 2, failed: 3 })).toBe(
		'Open Library has none for 2 books. Couldn’t reach Open Library for 3 books; try again later.'
	)
})

// Found on a phone: for an ISBN it has no cover for, Open Library answered
// with a blank 1x1 GIF, which was kept as the cover.
test('Open Library’s blank image is never kept, and one kept before is looked up again', async () => {
	const GIF = new Uint8Array(43)
	const blank = await book('Life 3.0')
	await app.db!.put(`/covers/${blank.id}`, GIF, { metadata: { contentType: 'image/gif' } })
	await updateBook(app.db!, blank.id, { coverUrl: 'https://covers.openlibrary.org/b/isbn/1-M.jpg' })
	const photo = await book('A photo')
	await setCover(app.db!, photo.id, GIF, 'image/gif')

	const asked: string[] = []
	stubFetch((url) => {
		asked.push(url)
		if (url.includes('/search.json')) {
			return Response.json({ docs: [
				{ title: 'Life 3.0', author_name: ['Somebody'], isbn: ['9'] },
				{ title: 'Life 3.0', author_name: ['Somebody'], cover_i: 3 }
			] })
		}
		return url.includes('/b/isbn/')
			? new Response(GIF, { headers: { 'content-type': 'image/gif' } })
			: new Response(new Uint8Array(500), { headers: { 'content-type': 'image/jpeg' } })
	})

	expect(await app.findMissingCovers()).toEqual({ found: 1, missing: [], failed: 0 })
	expect(asked.filter((u) => !u.includes('/search.json')), 'a cover by id before one by ISBN').toEqual([
		'https://covers.openlibrary.org/b/id/3-M.jpg'
	])
	expect((await getBook(app.db!, blank.id))?.coverUrl).toBe('https://covers.openlibrary.org/b/id/3-M.jpg')
	expect((await getCoverImage(app.db!, blank.id))?.data.byteLength).toBe(500)
	expect((await getCoverImage(app.db!, photo.id))?.data.byteLength, 'a photo stays, however small').toBe(43)
})

test('a result whose image doesn’t load gives way to the next one', async () => {
	const dune = await book('Dune')
	stubFetch((url) => {
		if (url.includes('/search.json')) {
			return Response.json({ docs: [
				{ title: 'Dune', author_name: ['Somebody'], cover_i: 1 },
				{ title: 'Dune', author_name: ['Somebody'], cover_i: 2 }
			] })
		}
		if (url.includes('/b/id/1-')) return new Response(null, { status: 404 })
		return new Response(new Uint8Array(500), { headers: { 'content-type': 'image/jpeg' } })
	})
	expect(await app.findMissingCovers()).toMatchObject({ found: 1 })
	expect((await getBook(app.db!, dune.id))?.coverUrl).toMatch(/\/b\/id\/2-M\.jpg$/)
})

test('the shelf knows while covers are being looked up', async () => {
	await book('Dune')
	let open!: () => void
	const gate = new Promise<void>((resolve) => (open = resolve))
	stubFetch(async () => {
		await gate
		return Response.json({ docs: [] })
	})
	const run = app.findMissingCovers()
	expect(app.findingCovers).toBe(true)
	open()
	await run
	expect(app.findingCovers).toBe(false)
})

