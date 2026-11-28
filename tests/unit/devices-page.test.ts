import { test, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest'
import { isActionFailure } from '@sveltejs/kit'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import createTestnet from 'hyperdht/testnet.js'
import HolebooksApp from '../../src/lib/server/app.ts'
import { load, actions } from '../../src/routes/devices/+page.server.ts'
import { form } from './helpers.ts'

// The Devices screen's actions, on apps with a DHT of their own.
let testnet: Awaited<ReturnType<typeof createTestnet>>
let root: string
let apps: HolebooksApp[] = []

beforeAll(async () => {
	testnet = await createTestnet(3, { host: '127.0.0.1' })
})

afterAll(() => testnet.destroy())

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), 'holebooks-devices-page-'))
})

afterEach(async () => {
	for (const app of apps) await app.close()
	apps = []
	await rm(root, { recursive: true, force: true })
})

async function device(): Promise<App.Locals> {
	const app = new HolebooksApp(join(root, `d${apps.length}`), {
		seed: false,
		swarm: { dht: testnet.createNode() }
	})
	await app.ready()
	apps.push(app)
	return { app }
}

type Action = keyof typeof actions
function act(name: Action, locals: App.Locals, fields: Record<string, string> = {}) {
	return (actions[name] as (e: unknown) => Promise<any>)({ request: form(fields), locals })
}

async function page(locals: App.Locals) {
	return (await load({ locals } as never)) as { devices: { name: string; self: boolean }[]; code: string | null; asking: { name: string } | null; joining: string | null }
}

test('lists this device, and renames it', async () => {
	const phone = await device()
	expect((await page(phone)).devices).toEqual([expect.objectContaining({ self: true, name: 'Unnamed device' })])
	expect(await act('rename', phone, { name: '  Phone ' })).toEqual({ renamed: true })
	expect((await page(phone)).devices[0].name).toBe('Phone')
	await act('rename', phone, { name: '' })
	expect((await page(phone)).devices[0].name, 'a blank name gets a default').toBe('My device')
})

test('shows a code until done, then links a device that types it', { timeout: 60_000 }, async () => {
	const phone = await device()
	const laptop = await device()

	const { code } = await act('open', phone, { name: 'Phone' })
	expect((await page(phone)).code).toBe(code)
	const joined = act('join', laptop, { code, name: 'Laptop' })
	// The phone's page asks, and its user allows.
	while ((await page(phone)).asking === null) await new Promise((r) => setTimeout(r, 100))
	expect((await page(phone)).asking).toEqual({ name: 'Laptop' })
	expect((await page(laptop)).joining, 'the laptop says it waits to be let in').toBe('waiting')
	expect(await act('allow', phone)).toEqual({ allowed: true })
	expect(await joined).toEqual({ joined: true })
	expect((await page(laptop)).joining).toBe(null)
	expect((await page(laptop)).devices.map((d) => d.name).sort()).toEqual(['Laptop', 'Phone'])

	const other = (await apps[0].devices.list()).find((d) => !d.self)!
	expect(await act('remove', phone, { key: other.key })).toEqual({ removed: true })
	expect((await page(phone)).devices).toHaveLength(1)

	await act('open', phone, { name: 'Phone' })
	expect(await act('close', phone)).toEqual({ closed: true })
	expect((await page(phone)).code).toBe(null)
})

test('refuses what isn’t a code, and says why a join or removal failed', async () => {
	const laptop = await device()
	vi.spyOn(console, 'error').mockImplementation(() => {})

	const typo = await act('join', laptop, { code: 'nope', name: 'Laptop' })
	expect(isActionFailure(typo) && typo.status).toBe(400)

	vi.spyOn(apps[0].devices, 'join').mockRejectedValueOnce(new Error('NOT_LET_IN'))
	const kept = await act('join', laptop, { code: 'abcde-fghjk' })
	expect(isActionFailure(kept) && kept.status).toBe(403)
	expect(JSON.stringify(kept)).toMatch('didn’t let this one in')

	vi.spyOn(apps[0].devices, 'join').mockRejectedValueOnce(new Error('NOT_ARRIVED'))
	const late = await act('join', laptop, { code: 'abcde-fghjk' })
	expect(isActionFailure(late) && late.status).toBe(504)
	expect(JSON.stringify(late)).toMatch('didn’t arrive')

	vi.spyOn(apps[0].devices, 'join').mockRejectedValue(new Error('unreachable'))
	const lost = await act('join', laptop, { code: 'abcde-fghjk' })
	expect(isActionFailure(lost) && lost.status).toBe(500)

	const last = await act('remove', laptop, { key: (await apps[0].devices.list())[0].key })
	expect(isActionFailure(last) && last.status, 'the last admin stays').toBe(400)

	vi.spyOn(apps[0].devices, 'open').mockRejectedValue(new Error('NOT_ADMIN'))
	const notAdmin = await act('open', laptop, { name: 'Laptop' })
	expect(isActionFailure(notAdmin) && notAdmin.status).toBe(400)
	vi.restoreAllMocks()
})
