import { test, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Corestore from 'corestore'
import Hyperbee from 'hyperbee2'
import HyperDB from 'hyperdb'
import def from '../../spec/hyperdb/index.js'
import HolebooksApp from '../../src/lib/server/app.ts'
import * as books from '../../src/lib/server/books.ts'

// A library as versions before beedrive wrote it: a HyperDB in the same
// Corestore, which the first open after the update copies into the drive.
let dir: string

beforeEach(async () => {
	dir = await mkdtemp(join(tmpdir(), 'holebooks-legacy-'))
})

afterEach(async () => {
	await rm(dir, { recursive: true, force: true })
})

async function writeLegacy(): Promise<void> {
	const store = new Corestore(join(dir, 'corestore'))
	const db = HyperDB.bee2(new Hyperbee(store, { name: 'holebooks-db' }), def)
	await db.ready()
	await db.insert('@holebooks/books', {
		id: 'old-1',
		title: 'Piranesi',
		author: 'Susanna Clarke',
		status: 'read',
		progress: 100,
		totalPages: 272,
		dateAdded: '2026-02-14',
		dateRead: '2026-03-01',
		rating: 5
	})
	await db.insert('@holebooks/books', {
		id: 'old-2',
		title: 'Dune',
		author: 'Frank Herbert',
		status: 'planned',
		progress: 0,
		dateAdded: '2026-03-01'
	})
	await db.insert('@holebooks/covers', {
		id: 'old-1',
		data: new Uint8Array([9, 8, 7]),
		contentType: 'image/png'
	})
	await db.flush()
	await db.close()
	await store.close()
}

test('books and covers from before beedrive are kept, and no sample books added', async () => {
	await writeLegacy()
	const app = new HolebooksApp(dir, { seed: true })
	await app.ready()

	const all = await books.getAllBooks(app.db!)
	expect(all.map((b) => b.id).sort()).toEqual(['old-1', 'old-2'])
	const piranesi = await books.getBook(app.db!, 'old-1')
	expect(piranesi).toEqual({
		id: 'old-1',
		title: 'Piranesi',
		author: 'Susanna Clarke',
		status: 'read',
		progress: 100,
		totalPages: 272,
		dateAdded: '2026-02-14',
		dateRead: '2026-03-01',
		rating: 5
	})
	expect((await books.getBook(app.db!, 'old-2'))?.totalPages, 'absent stays absent').toBe(undefined)
	const cover = await books.getCoverImage(app.db!, 'old-1')
	expect(cover?.contentType).toBe('image/png')
	expect(Array.from(cover!.data)).toEqual([9, 8, 7])

	// Once: a book deleted after the move doesn't come back.
	await books.deleteBook(app.db!, 'old-2')
	await app.close()
	const again = new HolebooksApp(dir, { seed: true })
	await again.ready()
	expect((await books.getAllBooks(again.db!)).map((b) => b.id)).toEqual(['old-1'])
	await again.close()
})
