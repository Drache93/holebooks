import { test, expect, beforeAll, afterAll } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import createTestnet from 'hyperdht/testnet.js'
import HolebooksApp from '../../src/lib/server/app.ts'
import * as books from '../../src/lib/server/books.ts'
import { format, parse } from '../../src/lib/server/code.ts'

// Two devices on a DHT of their own, linked by code the way a person would:
// one shows a code, the other types it.
let root: string
let testnet: Awaited<ReturnType<typeof createTestnet>>
let n = 0

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'holebooks-devices-'))
	testnet = await createTestnet(3, { host: '127.0.0.1' })
})

afterAll(async () => {
	await testnet.destroy()
	await rm(root, { recursive: true, force: true })
})

async function device(opts: { seed?: boolean; dir?: string } = {}): Promise<HolebooksApp> {
	const app = new HolebooksApp(opts.dir ?? join(root, `device-${++n}`), {
		seed: opts.seed ?? false,
		swarm: { dht: testnet.createNode() }
	})
	await app.ready()
	return app
}

// Wait until `check` holds, as replication takes a moment.
async function eventually(check: () => Promise<boolean>, ms = 15_000): Promise<void> {
	const end = Date.now() + ms
	while (!(await check())) {
		if (Date.now() > end) throw new Error('timed out')
		await new Promise((r) => setTimeout(r, 100))
	}
}

async function link(phone: HolebooksApp, laptop: HolebooksApp): Promise<void> {
	const code = await phone.devices.open('Phone')
	await phone.devices.announced()
	const joined = laptop.devices.join(code.toUpperCase(), 'Laptop')
	// The laptop says what it's waiting for, and the phone's user is asked
	// first, and allows it.
	expect(laptop.devices.joining).toBe('waiting')
	await eventually(async () => phone.devices.asking !== null)
	expect(phone.devices.asking).toEqual({ name: 'Laptop' })
	expect(laptop.devices.joining).toBe('waiting')
	phone.devices.allow()
	expect(await joined).toBe(true)
	expect(laptop.devices.joining).toBe(null)
}

const BOOK = { title: 'Middlemarch', author: 'George Eliot', status: 'planned' as const, progress: 0 }

test('codes read back as typed, and nothing else is one', () => {
	const code = format(new Uint8Array(10).fill(3))
	expect(code).toMatch(/^[a-z2-9]{5}-[a-z2-9]{5}$/)
	expect(parse(` ${code.toUpperCase()} `)).toBe(code.replace('-', ''))
	expect(parse('too-short')).toBe(null)
	expect(parse('0000000000')).toBe(null)
})

test('a device on its own has no network, and lists itself', async () => {
	const phone = await device()
	expect(phone.devices.swarm).toBe(null)
	const list = await phone.devices.list()
	expect(list).toHaveLength(1)
	expect(list[0]).toMatchObject({ self: true, admin: true, name: 'Unnamed device' })
	await phone.close()
})

test('a linked device gets the library and both can write to it', { timeout: 60_000 }, async () => {
	const phone = await device()
	const laptop = await device()
	const onPhone = await books.createBook(phone.db!, BOOK)
	const onLaptop = await books.createBook(laptop.db!, { ...BOOK, title: 'Persuasion' })

	await link(phone, laptop)

	// The laptop's own book comes along, and the phone's arrives.
	const titles = async (app: HolebooksApp) =>
		(await books.getAllBooks(app.db!)).map((b) => b.title).sort()
	await eventually(async () => (await titles(laptop)).length === 2)
	expect(await titles(laptop)).toEqual(['Middlemarch', 'Persuasion'])
	await eventually(async () => (await titles(phone)).length === 2)
	expect(await books.getBook(phone.db!, onLaptop.id)).toBeTruthy()

	// Both name each other.
	const names = (await phone.devices.list()).map((d) => d.name).sort()
	expect(names).toEqual(['Laptop', 'Phone'])

	// Different fields of one book, changed on each side at once, both hold.
	await Promise.all([
		books.updateBook(phone.db!, onPhone.id, { rating: 4 }),
		books.updateBook(laptop.db!, onPhone.id, { notes: 'From the laptop' })
	])
	const merged = async (app: HolebooksApp) => {
		const b = await books.getBook(app.db!, onPhone.id)
		return b?.rating === 4 && b?.notes === 'From the laptop'
	}
	await eventually(() => merged(phone))
	await eventually(() => merged(laptop))
	expect((await books.getAllBooks(phone.db!)).length, 'no conflicted copy').toBe(2)

	// The link outlives a restart.
	const dir = laptop.dir
	await laptop.close()
	const again = await device({ dir })
	expect(again.devices.swarm).not.toBe(null)
	await books.updateBook(again.db!, onPhone.id, { status: 'reading' })
	await eventually(async () => (await books.getBook(phone.db!, onPhone.id))?.status === 'reading')

	// The phone takes the laptop off.
	const other = (await phone.devices.list()).find((d) => !d.self)!
	await phone.devices.remove(other.key)
	expect(await phone.devices.list()).toHaveLength(1)

	await again.close()
	await phone.close()
})

test('a device with a library of its own joins one with many books, and nothing crashes', { timeout: 60_000 }, async () => {
	// As on Dominic's Mac: the joining device has books, so it writes them into
	// the shared library as soon as it joins. It may do that only once the
	// device showing the code has added it as a writer, which can arrive after
	// the library itself.
	const phone = await device({ seed: true })
	const laptop = await device()
	const image = new Uint8Array(2048).fill(7)
	for (let i = 0; i < 20; i++) {
		const book = await books.createBook(phone.db!, { ...BOOK, title: `Phone ${i}` })
		await books.putCover(phone.db!, book.id, image, 'image/jpeg')
	}
	for (let i = 0; i < 17; i++) {
		const book = await books.createBook(laptop.db!, { ...BOOK, title: `Laptop ${i}` })
		await books.putCover(laptop.db!, book.id, image, 'image/jpeg')
	}

	await link(phone, laptop)
	expect(laptop.db!.writable).toBe(true)

	const count = async (app: HolebooksApp) => (await books.getAllBooks(app.db!)).length
	await eventually(async () => (await count(phone)) === 9 + 20 + 17)
	await eventually(async () => (await count(laptop)) === 9 + 20 + 17)

	await laptop.close()
	await phone.close()
})

test('a device the user denies is kept out, and gets nothing', { timeout: 60_000 }, async () => {
	const phone = await device()
	const laptop = await device()
	await books.createBook(phone.db!, BOOK)
	laptop.devices.letIn = 5000

	const code = await phone.devices.open('Phone')
	await phone.devices.announced()
	const joined = laptop.devices.join(code, 'Laptop')
	await eventually(async () => phone.devices.asking !== null)
	phone.devices.deny()
	expect(phone.devices.asking).toBe(null)
	await eventually(async () => phone.devices.code === null)

	await expect(joined).rejects.toThrow('NOT_LET_IN')
	expect(laptop.devices.joining).toBe(null)
	expect(await phone.devices.list()).toHaveLength(1)
	expect(await books.getAllBooks(laptop.db!), 'the laptop keeps its own library').toEqual([])

	await laptop.close()
	await phone.close()
})

test('a code is on the library’s topic before anyone types it, and lets in one device', { timeout: 60_000 }, async () => {
	const phone = await device()
	const laptop = await device()
	const tablet = await device()
	tablet.devices.letIn = 5000

	const code = await phone.devices.open('Phone')
	// As Autopass does: the device let in finds this one on the library's
	// topic at once, over the connection pairing made.
	expect(phone.devices.swarm.status(phone.db!.discoveryKey)).not.toBe(null)
	const joined = laptop.devices.join(code, 'Laptop')
	await eventually(async () => phone.devices.asking !== null)
	phone.devices.allow()
	expect(await joined).toBe(true)
	expect(phone.devices.code, 'the code is used up').toBe(null)

	await expect(tablet.devices.join(code, 'Tablet')).rejects.toThrow('NOT_LET_IN')
	expect(phone.devices.asking).toBe(null)
	expect(await phone.devices.list()).toHaveLength(2)

	await tablet.close()
	await laptop.close()
	await phone.close()
})

test('a cover added on one device shows on the other', { timeout: 60_000 }, async () => {
	const phone = await device()
	const laptop = await device()
	await link(phone, laptop)
	const book = await books.createBook(phone.db!, BOOK)
	await books.putCover(phone.db!, book.id, new Uint8Array([1, 2, 3]), 'image/png')
	await eventually(async () => (await books.getCoverImage(laptop.db!, book.id)) !== null)
	const cover = await books.getCoverImage(laptop.db!, book.id)
	expect(cover?.contentType).toBe('image/png')
	expect(Array.from(cover!.data)).toEqual([1, 2, 3])
	await laptop.close()
	await phone.close()
})

test('a code that is not one is refused', async () => {
	const laptop = await device()
	expect(await laptop.devices.join('not a code', 'Laptop')).toBe(false)
	await laptop.close()
})

test('a code stops working when closed', async () => {
	const phone = await device()
	const code = await phone.devices.open('Phone')
	expect(phone.devices.code).toBe(code)
	await phone.devices.close()
	expect(phone.devices.code).toBe(null)
	await phone.close()
})

test('an edit on one device is pushed to the other’s open pages, without polling', { timeout: 60_000 }, async () => {
	const { GET } = await import('../../src/routes/api/events/+server.ts')
	const { load } = await import('../../src/routes/+page.server.ts')
	const phone = await device()
	const laptop = await device()
	await link(phone, laptop)

	// The laptop's open page, listening.
	const abort = new AbortController()
	const request = new Request('http://holebooks.test/api/events', { signal: abort.signal })
	const res = await GET({ locals: { app: laptop }, request } as never)
	expect(res.headers.get('content-type')).toBe('text/event-stream')
	const reader = res.body!.getReader()
	let heard = ''
	const until = async (text: string) => {
		while (!heard.includes(text)) heard += new TextDecoder().decode((await reader.read()).value)
	}
	await until(': listening')

	await books.createBook(phone.db!, { ...BOOK, title: 'From the phone' })
	await until('event: library')
	const shelf = (await load({ locals: { app: laptop }, url: new URL('http://holebooks.test/') } as never)) as { planned: { title: string }[] }
	expect(shelf.planned.map((b) => b.title)).toContain('From the phone')

	// A page that goes away stops listening.
	const listening = laptop.listenerCount('changed')
	abort.abort()
	expect(laptop.listenerCount('changed')).toBe(listening - 1)
	await reader.cancel()

	await laptop.close()
	await phone.close()
})
