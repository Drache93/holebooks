import { describe, test, expect, vi } from 'vitest'
import { isHttpError } from '@sveltejs/kit'
import { POST } from '../../src/routes/api/picker/+server.ts'
import { load } from '../../src/routes/book/[id]/+page.server.ts'
import { createBook } from '../../src/lib/server/books.ts'
import { useApp, thrown } from './helpers.ts'

type Picked = { name: string; data: Uint8Array } | null

const phone = vi.hoisted(() => ({
	available: false,
	picked: null as Picked,
	failure: null as Error | null,
	asked: [] as string[]
}))

vi.mock('holebooks-file-picker', () => ({
	pickerAvailable: () => phone.available,
	docs: null,
	pickFile: async (types: string[]) => {
		phone.asked.push(`pick ${types.join(',')}`)
		if (phone.failure) throw phone.failure
		return phone.picked
	},
	takePhoto: async () => {
		phone.asked.push('camera')
		if (phone.failure) throw phone.failure
		return phone.picked
	}
}))

const ctx = useApp()

function post(query: string) {
	const url = new URL(`http://holebooks.test/api/picker${query}`)
	return POST({ url, request: new Request(url, { method: 'POST' }) } as never)
}

function reset(state: Partial<typeof phone> = {}) {
	Object.assign(phone, { available: false, picked: null, failure: null, asked: [] }, state)
}

describe('the phone’s chooser and camera, for a page', () => {
	test('a photo picked comes back as its bytes, with its name', async () => {
		reset({ picked: { name: 'Bloody Dangerous – cover.jpg', data: new Uint8Array([0xff, 0xd8, 0xff]) } })
		const res = await post('?type=image/*')
		expect(phone.asked).toEqual(['pick image/*'])
		expect(res.status).toBe(200)
		expect(decodeURIComponent(res.headers.get('x-file-name')!)).toBe('Bloody Dangerous – cover.jpg')
		expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([0xff, 0xd8, 0xff])
	})

	test('?camera takes a photo instead', async () => {
		reset({ picked: { name: 'photo.jpg', data: new Uint8Array([1]) } })
		expect((await post('?camera')).status).toBe(200)
		expect(phone.asked).toEqual(['camera'])
	})

	test('backing out is a 204, with nothing to save', async () => {
		reset()
		expect((await post('?camera')).status).toBe(204)
		expect((await post('?type=image/*')).status).toBe(204)
	})

	test('a chooser that fails is a 500 with the reason', async () => {
		reset({ failure: new Error('No camera app here') })
		vi.spyOn(console, 'error').mockImplementation(() => {})
		const err = await thrown(() => post('?camera'))
		expect(isHttpError(err, 500) && err.body.message).toBe('No camera app here')
		vi.restoreAllMocks()
	})

	test('the book page offers them only on the phone', async () => {
		const book = await createBook(ctx.app.db!, { title: 'Dune', author: 'Frank Herbert', status: 'planned', progress: 0 })
		const page = () => load({ params: { id: book.id }, locals: ctx.locals } as never)
		reset({ available: true })
		expect(await page()).toMatchObject({ canPick: true })
		reset()
		expect(await page()).toMatchObject({ canPick: false })
	})
})
