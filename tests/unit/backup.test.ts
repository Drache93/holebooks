// Backing up: a copy kept in a folder, and a zip to save or download.
import { describe, test, expect, vi } from 'vitest'
import { mkdtemp, readFile, readdir, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isRedirect } from '@sveltejs/kit'
import { zipSync, strToU8 } from 'fflate'
import { createBook, deleteBook, getAllBooks, getCoverImage, putCover, updateBook } from '../../src/lib/server/books.ts'
import { packBackup, unpackBackup, isZip, backupFileName } from '../../src/lib/server/backup.ts'
import { readFolder, imageType, treeName } from '../../src/lib/server/folder.ts'
import b4a from 'b4a'
import { ZipJob } from '../../src/lib/server/zip.ts'
import { actions, load } from '../../src/routes/library/+page.server.ts'
import { GET as status } from '../../src/routes/api/backup/+server.ts'
import { GET as download } from '../../src/routes/api/backup/zip/+server.ts'
import { treeUriToPath } from '../../packages/file-picker/tree.js'
import { useApp, form, thrown } from './helpers.ts'

const picker = vi.hoisted(() => ({
	available: false,
	folder: null as { uri: string; name: string | null; path: string | null } | null,
	saved: [] as { name: string; type: string; data: Uint8Array }[],
	save: true
}))

vi.mock('holebooks-file-picker', () => ({
	pickerAvailable: () => picker.available,
	pickFile: async () => null,
	pickFolder: async () => picker.folder,
	docs: null,
	saveFile: async (name: string, type: string, data: Uint8Array) => {
		if (!picker.save) return null
		picker.saved.push({ name, type, data })
		return { name: 'Holebooks backup.zip' }
	}
}))

const ctx = useApp()
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3])

async function library() {
	const db = ctx.app.db!
	const dune = await createBook(db, { title: 'Dune', author: 'Frank Herbert', status: 'reading', progress: 10, notes: 'Spice' })
	await putCover(db, dune.id, JPEG, 'image/jpeg')
	const piranesi = await createBook(db, { title: 'Piranesi', author: 'Susanna Clarke', status: 'planned', progress: 0 })
	return { dune, piranesi }
}

function act(name: keyof typeof actions, fields: Record<string, string> = {}) {
	return (actions[name] as (e: unknown) => Promise<unknown>)({ request: form(fields), locals: ctx.locals })
}

// Android's documents, as a map of paths to bytes.
function fakeDocs() {
	const docs = {
		files: new Map<string, Uint8Array>(),
		writes: 0,
		fail: null as string | null,
		async write(_tree: string, path: string, data: Uint8Array) {
			if (docs.fail) throw new Error(docs.fail)
			docs.writes++
			docs.files.set(path, new Uint8Array(data))
		},
		async delete(_tree: string, path: string) {
			docs.files.delete(path)
		},
		async list(_tree: string, dir: string) {
			if (docs.fail) throw new Error(docs.fail)
			return [...docs.files.keys()].filter((p) => p.startsWith(dir + '/')).map((p) => p.slice(dir.length + 1))
		},
		async read(_tree: string, path: string) {
			return docs.files.get(path) ?? null
		}
	}
	return docs
}

async function tmp() {
	return mkdtemp(join(tmpdir(), 'holebooks-folder-'))
}

describe('the backup zip', () => {
	test('holds library.json and each cover as an image, and reads back the same', async () => {
		const { dune } = await library()
		const progress: number[] = []
		const zip = await packBackup(ctx.app.db!, (done) => progress.push(done))
		expect(isZip(zip)).toBe(true)
		expect(progress).toEqual([1, 2])

		const books = unpackBackup(zip)
		expect(books.map((b) => b.title).sort()).toEqual(['Dune', 'Piranesi'])
		const back = books.find((b) => b.id === dune.id)!
		expect(back).toMatchObject({ notes: 'Spice', cover: { contentType: 'image/jpeg' } })
		expect(Buffer.from(back.cover!.data, 'base64')).toEqual(Buffer.from(JPEG))
		expect(books.find((b) => b.title === 'Piranesi')?.cover).toBeUndefined()
	})

	test('a zip that isn’t a backup, or is damaged, says so', () => {
		expect(() => unpackBackup(zipSync({ 'photo.jpg': JPEG }))).toThrow('it has no library.json')
		expect(() => unpackBackup(zipSync({ 'library.json': strToU8('{') }))).toThrow('not valid JSON')
		expect(() => unpackBackup(new Uint8Array([0x50, 0x4b, 3, 4, 9, 9]))).toThrow('damaged')
		expect(isZip(new TextEncoder().encode('{"books":[]}'))).toBe(false)
		expect(backupFileName(new Date('2026-11-28T10:00:00Z'))).toBe('holebooks-2026-11-28.zip')
	})

	test('on a computer it is made in the background and downloaded', async () => {
		await library()
		expect(await act('zip')).toEqual({ zipping: true })
		await ctx.app.zip!.finished
		const res = await status({ locals: ctx.locals } as never)
		expect((await res.json()).zip).toMatchObject({ state: 'ready', done: 2, total: 2 })

		const file = await download({ locals: ctx.locals } as never)
		expect(file.headers.get('content-disposition')).toMatch(/^attachment; filename="holebooks-.+\.zip"$/)
		expect(unpackBackup(new Uint8Array(await file.arrayBuffer()))).toHaveLength(2)
	})

	test('on the phone it goes to the save screen, and backing out is said', async () => {
		await library()
		picker.available = true
		try {
			await act('zip')
			await ctx.app.zip!.finished
			expect(ctx.app.zip!.status()).toMatchObject({ state: 'saved', name: 'Holebooks backup.zip' })
			expect(picker.saved[0]).toMatchObject({ type: 'application/zip' })
			expect(unpackBackup(picker.saved[0].data)).toHaveLength(2)

			picker.save = false
			await act('zip')
			await ctx.app.zip!.finished
			expect(ctx.app.zip!.state).toBe('cancelled')
		} finally {
			picker.available = false
			picker.save = true
			picker.saved = []
		}
	})

	test('a backup that can’t be packed says why, and nothing downloads before one is made', async () => {
		expect(await thrown(() => download({ locals: ctx.locals } as never))).toMatchObject({ status: 404 })
		vi.spyOn(ctx.app.db!, 'list').mockImplementation(() => {
			throw new Error('disk gone')
		})
		const job = new ZipJob(ctx.app.db!)
		await job.finished
		expect(job.status()).toMatchObject({ state: 'failed', error: 'disk gone' })
		vi.restoreAllMocks()
	})

	test('importing a backup zip restores its books and covers', async () => {
		const { dune } = await library()
		const zip = await packBackup(ctx.app.db!)
		const body = new FormData()
		body.set('file', new Blob([zip as BlobPart]), 'holebooks.zip')
		body.set('replace', 'on')
		await updateBook(ctx.app.db!, dune.id, { notes: 'changed' })
		const request = new Request('http://holebooks.test/', { method: 'POST', body })
		const err = await thrown(() => (actions.import as (e: unknown) => Promise<unknown>)({ request, locals: ctx.locals }))
		expect(isRedirect(err) && err.location).toBe('/shelf?added=2&updated=0')
		const books = await getAllBooks(ctx.app.db!)
		const back = books.find((b) => b.title === 'Dune')!
		expect(back.notes).toBe('Spice')
		expect((await getCoverImage(ctx.app.db!, back.id))?.data).toEqual(Buffer.from(JPEG))
	})
})

describe('a copy in a folder', () => {
	test('is books as JSON and covers as images, in a Holebooks folder, and the page says it’s up to date', async () => {
		const { dune } = await library()
		const dir = await tmp()
		try {
			expect(await act('folder', { path: dir })).toEqual({ syncing: true })
			await ctx.app.folder.sync()
			const out = join(dir, 'Holebooks')
			expect((await readdir(join(out, 'books'))).length).toBe(2)
			expect(JSON.parse(await readFile(join(out, 'books', `${dune.id}.json`), 'utf8'))).toMatchObject({ title: 'Dune' })
			expect(await readFile(join(out, 'covers', dune.id))).toEqual(Buffer.from(JPEG))

			const page = (await load({ locals: ctx.locals } as never)) as { folder: { path: string; state: string; lastSynced: number } }
			expect(page.folder).toMatchObject({ path: out, state: 'synced' })
			expect(page.folder.lastSynced).toBeGreaterThan(0)
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})

	test('follows the library: a new book, an edit and a removal reach the folder by themselves', async () => {
		const dir = await tmp()
		try {
			ctx.app.folder.settle = 10
			await ctx.app.folder.start(join(dir, 'Holebooks'))
			const book = await createBook(ctx.app.db!, { title: 'Dune', author: 'Frank Herbert', status: 'planned', progress: 0 })
			const file = join(dir, 'Holebooks', 'books', `${book.id}.json`)
			await expect.poll(() => readFile(file, 'utf8').catch(() => '')).toContain('Dune')
			await updateBook(ctx.app.db!, book.id, { notes: 'Spice' })
			await expect.poll(() => readFile(file, 'utf8').catch(() => '')).toContain('Spice')
			await ctx.app.db!.del(`/books/${book.id}.json`)
			await expect.poll(() => readFile(file, 'utf8').then(() => 'there', () => 'gone')).toBe('gone')
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})

	test('is kept across a restart, until stopped; the files stay', async () => {
		const dir = await tmp()
		try {
			await library()
			await ctx.app.folder.start(dir)
			await ctx.app.close()
			ctx.app = new (ctx.app.constructor as typeof import('../../src/lib/server/app.ts').default)(ctx.dir, { seed: false, lookups: false })
			await ctx.app.ready()
			ctx.locals = { app: ctx.app }
			expect(ctx.app.folder.path).toBe(join(dir, 'Holebooks'))

			expect(await act('stopFolder')).toEqual({ stopped: true })
			expect(ctx.app.folder.status()).toMatchObject({ path: null, state: 'off' })
			expect((await readdir(join(dir, 'Holebooks', 'books'))).length).toBe(2)
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})

	test('restores the library from the folder', async () => {
		const { dune } = await library()
		const dir = await tmp()
		try {
			await ctx.app.folder.start(dir)
			await updateBook(ctx.app.db!, dune.id, { notes: 'changed' })
			await ctx.app.folder.stop()
			await ctx.app.folder.start(join(dir, 'elsewhere'))
			ctx.app.folder.path = join(dir, 'Holebooks')

			const err = await thrown(() => act('restoreFolder', { replace: 'on' }))
			expect(isRedirect(err) && err.location).toBe('/shelf?added=2&updated=0')
			const back = (await getAllBooks(ctx.app.db!)).find((b) => b.title === 'Dune')!
			expect((await getCoverImage(ctx.app.db!, back.id))?.data).toEqual(Buffer.from(JPEG))
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})

	test('a folder it can’t write to is said on the page, and a bad path is refused', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})
		const dir = await tmp()
		try {
			await writeFile(join(dir, 'Holebooks'), 'a file, not a folder')
			await library()
			await expect(ctx.app.folder.start(dir)).rejects.toThrow()
			expect(ctx.app.folder.status()).toMatchObject({ state: 'failed' })
			expect(ctx.app.folder.error).toBeTruthy()
			await ctx.app.folder.stop()
		} finally {
			await rm(dir, { recursive: true, force: true })
			vi.restoreAllMocks()
		}
		expect(await act('folder', { path: '' })).toMatchObject({ status: 400 })
		expect(await act('folder', { path: 'relative/dir' })).toMatchObject({ status: 400 })
		expect(await act('restoreFolder')).toMatchObject({ status: 400, data: { message: 'No folder is set up' } })
	})

	test('on the phone a chosen folder is written through its URI, a cloud app’s too, and kept up to date', async () => {
		const { dune, piranesi } = await library()
		const docs = fakeDocs()
		// Left from an earlier copy: removed, as the library has no such book.
		docs.files.set('books/old.json', strToU8('{}'))
		// Not the copy's: left alone.
		docs.files.set('notes.txt', strToU8('mine'))
		ctx.app.folder.docs = docs
		picker.available = true
		try {
			picker.folder = null
			expect(await act('folder')).toEqual({ cancelled: true })
			picker.folder = { uri: 'content://proton/tree/root%2Fbackups', name: 'Proton Drive › Backups', path: null }
			expect(await act('folder')).toEqual({ syncing: true })
			await ctx.app.folder.sync()
			expect([...docs.files.keys()].sort()).toEqual([
				'notes.txt',
				`books/${dune.id}.json`,
				`books/${piranesi.id}.json`,
				`covers/${dune.id}`
			].sort())
			expect(JSON.parse(b4a.toString(docs.files.get(`books/${dune.id}.json`)!)).title).toBe('Dune')
			expect(docs.files.get(`covers/${dune.id}`)).toEqual(JPEG)
			const page = (await load({ locals: ctx.locals } as never)) as { folder: { path: string; state: string } }
			expect(page.folder).toMatchObject({ path: 'Proton Drive › Backups', state: 'synced' })

			// Only what changed is written again.
			docs.writes = 0
			await updateBook(ctx.app.db!, dune.id, { progress: 50 })
			await ctx.app.folder.sync()
			expect(docs.writes).toBe(1)
			expect(JSON.parse(b4a.toString(docs.files.get(`books/${dune.id}.json`)!)).progress).toBe(50)

			await deleteBook(ctx.app.db!, piranesi.id)
			await ctx.app.folder.sync()
			expect(docs.files.has(`books/${piranesi.id}.json`)).toBe(false)

			// And it reads back, cover included.
			const books = await ctx.app.folder.read()
			expect(books.map((b) => b.title)).toEqual(['Dune'])
			expect(books[0].cover?.contentType).toBe('image/jpeg')
		} finally {
			picker.available = false
			picker.folder = null
			await ctx.app.folder.stop()
		}
	})

	test('a chosen folder that can’t be written says so on the page', async () => {
		await library()
		const docs = fakeDocs()
		docs.fail = 'java.io.FileNotFoundException: gone'
		ctx.app.folder.docs = docs
		await expect(ctx.app.folder.startTree('content://x/tree/primary%3ABackups')).rejects.toThrow('gone')
		expect(ctx.app.folder.status()).toMatchObject({ path: 'Backups', state: 'failed', error: 'java.io.FileNotFoundException: gone' })
		await ctx.app.folder.stop()
	})

	test('Documents is offered without choosing: the copy goes in Documents/Holebooks', async () => {
		await library()
		const home = await tmp()
		const was = process.env.HOME
		process.env.HOME = home
		try {
			expect(await act('folder', { documents: 'on' })).toEqual({ syncing: true })
			expect(ctx.app.folder.path).toBe(join(home, 'Documents', 'Holebooks'))
			await ctx.app.folder.sync()
			expect(await readdir(join(home, 'Documents', 'Holebooks'))).toContain('books')
		} finally {
			await ctx.app.folder.stop()
			process.env.HOME = was
			await rm(home, { recursive: true, force: true })
		}
	})

	test('reading a folder with no books says so, and covers keep their type', async () => {
		const dir = await tmp()
		try {
			await expect(readFolder(dir)).rejects.toThrow('There are no Holebooks books')
			await mkdir(join(dir, 'books'))
			expect(imageType(new Uint8Array([0x89, 0x50]))).toBe('image/png')
			expect(imageType(new Uint8Array([0x47, 0x49]))).toBe('image/gif')
			expect(imageType(new Uint8Array([0x52, 0x49, 0, 0, 0, 0, 0, 0, 0x57]))).toBe('image/webp')
			expect(imageType(JPEG)).toBe('image/jpeg')
		} finally {
			await rm(dir, { recursive: true, force: true })
		}
	})
})

test('a folder chosen on Android maps to its path on the phone', () => {
	expect(treeUriToPath('content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FBooks')).toBe(
		'/storage/emulated/0/Documents/Books'
	)
	expect(treeUriToPath('content://com.android.externalstorage.documents/tree/primary%3A')).toBe('/storage/emulated/0')
	expect(treeName('content://com.android.externalstorage.documents/tree/primary%3ADocuments%2FBooks')).toBe('Books')
	expect(treeName('content://x/tree/primary%3A')).toBe('the chosen folder')
	expect(treeUriToPath('content://x/tree/1A2B-3C4D%3AMusic')).toBe('/storage/1A2B-3C4D/Music')
	expect(treeUriToPath('content://com.google.drive/tree/abc')).toBe(null)
	expect(treeUriToPath('content://x/document/1')).toBe(null)
})
