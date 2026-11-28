import { describe, test, expect, vi } from 'vitest'
import { isActionFailure } from '@sveltejs/kit'
import { actions } from '../../src/routes/book/[id]/+page.server.ts'
import { createBook, getBook, getCoverImage } from '../../src/lib/server/books.ts'
import { imageType } from '../../src/lib/server/image.ts'
import { useApp } from './helpers.ts'

const ctx = useApp()

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3])
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 4, 5, 6])

async function add() {
	return createBook(ctx.app.db!, { title: 'Bloody Dangerous', author: 'Jack Bryan', status: 'planned', progress: 0 })
}

// A POST to ?/setCover with the photo as a file, the way the book page sends it.
function upload(id: string, photo?: Uint8Array<ArrayBuffer>, name = 'cover.jpg') {
	const body = new FormData()
	if (photo) body.set('cover', new Blob([photo]), name)
	const request = new Request('http://holebooks.test/', { method: 'POST', body })
	return actions.setCover({ params: { id }, request, locals: ctx.locals } as never)
}

function message(res: unknown) {
	return isActionFailure(res) ? [res.status, (res.data as unknown as { message: string }).message] : res
}

describe('setting a cover photo', () => {
	test('adds a cover to a book that had none, typed from its bytes', async () => {
		const book = await add()
		expect(await upload(book.id, PNG, 'IMG_2041.HEIC')).toEqual({ ok: true })
		const cover = await getCoverImage(ctx.app.db!, book.id)
		expect(cover?.contentType).toBe('image/png')
		expect([...cover!.data]).toEqual([...PNG])
		expect((await getBook(ctx.app.db!, book.id))!.coverVersion).toBeGreaterThan(0)
	})

	test('a new photo replaces the old one, with a new version for its address', async () => {
		const book = await add()
		await upload(book.id, PNG)
		const first = (await getBook(ctx.app.db!, book.id))!.coverVersion!
		await new Promise((resolve) => setTimeout(resolve, 5))
		await upload(book.id, JPEG)
		const cover = await getCoverImage(ctx.app.db!, book.id)
		expect(cover?.contentType).toBe('image/jpeg')
		expect([...cover!.data]).toEqual([...JPEG])
		expect((await getBook(ctx.app.db!, book.id))!.coverVersion).toBeGreaterThan(first)
	})

	test('replaces a cover from Open Library and keeps its address as a fallback', async () => {
		const book = await createBook(ctx.app.db!, { title: 'Dune', author: 'Frank Herbert', status: 'planned', progress: 0, coverUrl: 'https://covers.test/wrong.jpg' })
		await upload(book.id, JPEG)
		const after = (await getBook(ctx.app.db!, book.id))!
		expect(after.coverUrl).toBe('https://covers.test/wrong.jpg')
		expect((await getCoverImage(ctx.app.db!, book.id))?.contentType).toBe('image/jpeg')
	})

	test('no photo chosen says so', async () => {
		const book = await add()
		expect(message(await upload(book.id))).toEqual([400, 'Choose a photo for the cover'])
	})

	test('a file that isn’t an image is refused, and the old cover stays', async () => {
		const book = await add()
		await upload(book.id, PNG)
		const res = await upload(book.id, new TextEncoder().encode('not a photo'), 'notes.txt')
		expect(message(res)).toEqual([400, 'That isn’t a photo the app can show. Use a JPEG, PNG or WebP'])
		expect((await getCoverImage(ctx.app.db!, book.id))?.contentType).toBe('image/png')
	})

	test('a photo over 15 MB is refused', async () => {
		const book = await add()
		const big = new Uint8Array(15 * 1024 * 1024 + 1)
		big.set(JPEG)
		expect(message(await upload(book.id, big))).toEqual([400, 'That photo is too big. Use one under 15 MB'])
	})

	test('an unknown book is a 404', async () => {
		expect(message(await upload('nope', PNG))).toEqual([404, 'Not found'])
	})

	test('a storage failure is a 500 with the reason', async () => {
		const book = await add()
		vi.spyOn(ctx.app.db!, 'put').mockRejectedValue(new Error('disk full'))
		vi.spyOn(console, 'error').mockImplementation(() => {})
		expect(message(await upload(book.id, PNG))).toEqual([500, 'disk full'])
		vi.restoreAllMocks()
	})
})

describe('imageType', () => {
	test('knows the images a web view draws', () => {
		expect(imageType(JPEG)).toBe('image/jpeg')
		expect(imageType(PNG)).toBe('image/png')
		expect(imageType(new TextEncoder().encode('GIF89a'))).toBe('image/gif')
		expect(imageType(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe('image/webp')
	})

	test('anything else is null, HEIC and short files included', () => {
		expect(imageType(new TextEncoder().encode('\0\0\0\x18ftypheic'))).toBeNull()
		expect(imageType(new TextEncoder().encode('RIFF\0\0\0\0WAVE'))).toBeNull()
		expect(imageType(new Uint8Array([0xff, 0xd8]))).toBeNull()
		expect(imageType(new Uint8Array())).toBeNull()
	})
})
