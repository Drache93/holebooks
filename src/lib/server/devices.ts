// Linking devices to one library, after ekho's lib/devices.ts: one device
// shows a ten-character code, the other types it, and blind-pairing carries
// the rest. The code keys both sides, so the joining device rebuilds the
// invite from the code alone.
//
// What goes each way, sealed by blind-pairing:
//   request: the joining device's name, and the key its writer will have
//   answer:  the drive's key and block encryption key, signed with the invite
//
// The device showing the code asks its user first ("Laptop wants to join"),
// and only on Allow adds the writer and answers, so the new device can write
// as soon as it opens the drive. Deny, or no answer while the code is open,
// sends nothing: the keys never leave. Once a library has more
// than one device, every device joins a swarm on the drive's discovery key and
// replicates its Corestore there. Everything in it is block encrypted, so a
// peer without the key sees only ciphertext.
import Hyperswarm from 'hyperswarm'
import BlindPairing from 'blind-pairing'
import Wakeup from 'protomux-wakeup'
import crypto from 'hypercore-crypto'
import b4a from 'b4a'
import { format, parse } from './code.ts'
import type HolebooksApp from './app.ts'
import type { DB } from './app.ts'

export interface Device {
	key: string
	name: string
	admin: boolean
	// This device.
	self: boolean
}

// How long a code works for.
const OPEN = 10 * 60 * 1000
// What a request may carry: a name and a key, nothing big. Checked before it's
// parsed, as anyone holding the code can send one.
const REQUEST_MAX = 1024
const NAME_MAX = 40
// How long a joining device waits for the library to arrive.
const ARRIVE = 60 * 1000
// How long a joining device waits to be let in, while the other device's
// user decides.
const LET_IN = 3 * 60 * 1000

const namePath = (key: string) => `/devices/${key}.json`

export default class Devices {
	app: HolebooksApp
	swarmOptions: object
	swarm: any = null
	pairing: any = null
	// The code on show, while one is.
	code: string | null = null
	// A device that typed the code, waiting for this device's user to allow it.
	asking: { name: string } | null = null
	// Where a join this device started is: waiting to be let in by the other
	// device, waiting for the library to arrive, or copying this device's books
	// into it. Null when there's none.
	joining: 'waiting' | 'arriving' | 'copying' | null = null
	_decide: ((allowed: boolean) => void) | null = null
	_member: any = null
	_expiry: ReturnType<typeof setTimeout> | null = null
	_topic: Uint8Array | null = null
	// Tells the library's devices about each other's writers over every
	// connection, as Autopass does: shared by every drive this device opens, so
	// a connection made while pairing carries the library it joins.
	wakeup: any
	// The code on show has let a device in: anyone else typing it is ignored.
	_used = false
	_onupdate: () => void

	// How long a join waits to be let in.
	letIn: number

	constructor(app: HolebooksApp, opts: { swarm?: object; letIn?: number } = {}) {
		this.app = app
		this.letIn = opts.letIn ?? LET_IN
		this.swarmOptions = opts.swarm ?? {}
		this._onupdate = () => this._download()
		this.wakeup = new Wakeup()
	}

	get db(): DB {
		return this.app.db!
	}

	async ready(): Promise<void> {
		if ((await this.list()).length > 1) this._share()
	}

	// Every device that writes to this library.
	async list(): Promise<Device[]> {
		const self = hex(this.db.localKey)
		const devices: Device[] = []
		for await (const writer of this.db.listWriters() as AsyncIterable<{ key: Uint8Array; admin: boolean }>) {
			const key = hex(writer.key)
			devices.push({ key, admin: writer.admin, self: key === self, name: await this._name(key) })
		}
		return devices
	}

	// A code for another device to type, open for ten minutes. Only an admin
	// can add devices, which the first device of a library is.
	async open(name: string): Promise<string> {
		await this.close()
		await this._rename(hex(this.db.localKey), name)

		const code = format(crypto.randomBytes(10))
		const { seed, key } = keys(parse(code)!)
		const answer = { key: hex(this.db.key!), encryption: this.app.encryption }
		const { publicKey, discoveryKey, additional } = BlindPairing.createInvite(key, {
			seed,
			data: b4a.from(JSON.stringify(answer))
		})

		// On the library's topic before anyone types the code, as Autopass is, so
		// the device let in finds this one at once.
		this._share()
		this._used = false
		this._pairing()
		this._member = this.pairing.addMember({
			discoveryKey,
			onadd: async (candidate: any) => {
				if (this._used) return
				candidate.open(publicKey)
				const asked = request(candidate.userData)
				if (asked === null) return candidate.deny()
				// Denied: nothing is sent back, and the code closes. (A denial
				// would throw inside blind-pairing on the other device.)
				if (!(await this._ask(asked.name))) return this.close()

				await this.db.addWriter(b4a.from(asked.writer, 'hex'))
				await this._rename(asked.writer, asked.name)
				candidate.confirm({ key, additional })
				console.log('[devices] let in', asked.name)
				// One device per code. The code stays open until it expires or the
				// user is done, so the connection it made keeps carrying the
				// library to the new device.
				this._used = true
				this.code = null
				this.app.changed('devices')
			}
		})
		this.code = code
		this._expiry = setTimeout(() => this.close(), OPEN)
		return code
	}

	// Resolves once an open code can be found by the other device.
	async announced(): Promise<void> {
		if (this._member !== null) await this._member.flushed()
	}

	// Let in, or keep out, the device asking to join.
	allow(): void {
		this._answer(true)
	}

	deny(): void {
		this._answer(false)
	}

	// Asks this device's user about a device that typed the code. One at a
	// time: another asking meanwhile is kept out.
	_ask(name: string): Promise<boolean> {
		if (this.asking !== null) return Promise.resolve(false)
		this.asking = { name: clip(name) || 'Unnamed device' }
		this.app.changed('devices')
		return new Promise((resolve) => (this._decide = resolve))
	}

	_answer(allowed: boolean): void {
		const decide = this._decide
		this.asking = null
		this._decide = null
		if (decide) {
			this.app.changed('devices')
			decide(allowed)
		}
	}

	// Stop accepting the code on show. A device still asking is kept out.
	async close(): Promise<void> {
		this._answer(false)
		if (this._expiry !== null) clearTimeout(this._expiry)
		this._expiry = null
		this.code = null
		if (this._member === null) return
		const member = this._member
		this._member = null
		await member.close()
	}

	// Join the library another device shows a code for. This device's books
	// are copied into it. False if the code isn't one.
	async join(typed: string, name: string): Promise<boolean> {
		const code = parse(typed)
		if (code === null) return false

		const { seed, key } = keys(code)
		const { invite } = BlindPairing.createInvite(key, { seed })
		this._join('waiting')
		try {
			const next = await this.app._nextWriter()
			const userData = b4a.from(JSON.stringify({ name: clip(name), writer: hex(next.key) }))
			const answer = await this._letIn(invite, userData)
			this._unshare()
			const old = await this.app._switch(next.name, b4a.from(answer.key, 'hex'), answer.encryption)
			this._share()
			console.log('[devices] let in; waiting for the library')
			this._join('arriving')
			await this._arrived()
			console.log('[devices] library arrived; adding this device’s books')
			this._join('copying')
			await this.app._adopt(old)
			console.log('[devices] joined')
		} finally {
			this._join(null)
		}
		return true
	}

	// Until the other device lets this one in, and its answer: the drive's key
	// and encryption key. Rejects NOT_LET_IN after `letIn`.
	async _letIn(invite: Uint8Array, userData: Uint8Array): Promise<{ key: string; encryption: string }> {
		this._pairing()
		let candidate: any = null
		let timer: ReturnType<typeof setTimeout> | null = null
		const result = await new Promise<any>((resolve, reject) => {
			candidate = this.pairing.addCandidate({ invite, userData, onadd: resolve })
			timer = setTimeout(() => reject(new Error('NOT_LET_IN')), this.letIn)
		})
			.finally(() => clearTimeout(timer!))
			.catch(async (err) => {
				await candidate.close()
				throw err
			})
		// Signed with the invite's key, which only the code gives: blind-pairing
		// checks that before this.
		return JSON.parse(b4a.toString(result.data))
	}

	// Take a device off this library. Its books stay. A device can remove
	// itself, and an admin any device but the last admin.
	async remove(key: string): Promise<void> {
		await this.db.removeWriter(b4a.from(key, 'hex'))
	}

	async rename(name: string): Promise<void> {
		await this._rename(hex(this.db.localKey), name)
	}

	async destroy(): Promise<void> {
		await this.close()
		this._unshare()
		if (this.pairing) await this.pairing.close()
		if (this.swarm) await this.swarm.destroy()
		this.wakeup.destroy()
	}

	// Until the drive's first op has come from the device that made it, and
	// the op adding this device as a writer: a drive can't be written before
	// either. The second can come after the first, and a write before it
	// fails ("Not writable"), as a join with books of its own did.
	_join(step: Devices['joining']): void {
		this.joining = step
		this.app.changed('devices')
	}

	// Checked again on each change to the drive (an op applied, this device
	// made a writer), never on a timer.
	async _arrived(): Promise<void> {
		const end = Date.now() + ARRIVE
		const auto = this.db.auto
		const bee = this.db.view.bee
		let wake = noop
		const onchange = () => wake()
		auto.on('update', onchange)
		auto.on('writable', onchange)
		bee.on('update', onchange)
		try {
			for (;;) {
				// Before the check, so a change during it isn't missed.
				const changed = new Promise<void>((resolve) => (wake = resolve))
				if (await this._before(end, this._ready())) return
				await this._before(end, changed)
			}
		} finally {
			auto.off('update', onchange)
			auto.off('writable', onchange)
			bee.off('update', onchange)
		}
	}

	// Whether the library has arrived and this device may write to it. Either
	// can wait on the other device: reading the first op asks it for a block.
	async _ready(): Promise<boolean> {
		return (await (this.db as any).getFormatVersion()) !== 0 && this.db.writable
	}

	// What `step` gives, unless `end` comes first: then NOT_ARRIVED.
	async _before<T>(end: number, step: Promise<T>): Promise<T> {
		let timer: ReturnType<typeof setTimeout> | null = null
		const late = new Promise<never>((resolve, reject) => {
			timer = setTimeout(() => reject(new Error('NOT_ARRIVED')), Math.max(0, end - Date.now()))
		})
		step.catch(noop)
		try {
			return await Promise.race([step, late])
		} finally {
			clearTimeout(timer!)
		}
	}

	async _name(key: string): Promise<string> {
		const data = await this.db.get(namePath(key))
		return data ? JSON.parse(b4a.toString(data)).name : 'Unnamed device'
	}

	async _rename(key: string, name: string): Promise<void> {
		const clipped = clip(name)
		if (clipped && (await this._name(key)) === clipped) return
		await this.db.put(namePath(key), b4a.from(JSON.stringify({ name: clipped })), {
			inline: 'json'
		})
	}

	_swarm(): any {
		if (this.swarm === null) {
			this.swarm = new Hyperswarm(this.swarmOptions)
			this.swarm.on('connection', (conn: any) => {
				// A peer dropping is ordinary: without a listener, its error would be
				// thrown.
				conn.on('error', noop)
				this.app.store!.replicate(conn)
				this.wakeup.addStream(conn)
			})
		}
		return this.swarm
	}

	_pairing(): void {
		// Poll often: someone is waiting, code in hand.
		if (this.pairing === null) this.pairing = new BlindPairing(this._swarm(), { poll: 5000 })
	}

	// Replicate the library with its other devices, and keep covers local.
	_share(): void {
		const topic = this.db.discoveryKey!
		if (this._topic !== null && b4a.equals(this._topic, topic)) return
		this._unshare()
		this._topic = topic
		this._swarm().join(topic)
		this.db.auto.on('update', this._onupdate)
		this._download()
	}

	_unshare(): void {
		if (this._topic === null) return
		this.swarm.leave(this._topic)
		this._topic = null
		this.db.auto.off('update', this._onupdate)
	}

	// Covers are blobs in the core of whoever added them: pull them here, so
	// they show when that device is away.
	_download(): void {
		this.db.download('/covers').done().catch(noop)
	}
}

// What a code keys: the invite's seed, and the key the invite is for, whose
// discovery key both sides look for each other on.
function keys(code: string): { seed: Uint8Array; key: Uint8Array } {
	return {
		seed: crypto.hash(b4a.from('holebooks link seed ' + code)),
		key: crypto.hash(b4a.from('holebooks link key ' + code))
	}
}

// A request's user data, or null if it isn't one: too big, not JSON, or not
// the fields a request has. From the network, so checked.
function request(data: Uint8Array): { name: string; writer: string } | null {
	if (data.byteLength > REQUEST_MAX) return null
	let asked: any
	try {
		asked = JSON.parse(b4a.toString(data))
	} catch {
		return null
	}
	if (typeof asked?.name !== 'string' || asked.name.length > NAME_MAX) return null
	if (typeof asked.writer !== 'string' || !/^[0-9a-f]{64}$/.test(asked.writer)) return null
	return { name: asked.name, writer: asked.writer }
}

function clip(name: string): string {
	return name.trim().slice(0, NAME_MAX)
}

function hex(key: Uint8Array): string {
	return b4a.toString(key, 'hex')
}

function noop() {}
