import ReadyResource from 'ready-resource'
import Corestore from 'corestore'
import Beedrive from 'beedrive'
import crypto from 'hypercore-crypto'
import b4a from 'b4a'
import storage from 'bare-storage'
import path from 'path'
import { seedIfEmpty, migrateCoverImages, putBook, putCover, getAllBooks } from './books.ts'
import { readLegacy } from './legacy.ts'
import Devices from './devices.ts'
import FolderSync from './folder.ts'
import type { ZipJob } from './zip.ts'
import { findMissingCovers, type CoverSearch } from './library.ts'

// The library: a beedrive of book files, shared by every linked device.
export type DB = Beedrive

export interface AppOptions {
	// Leave the seed books out, for tests that want an empty library.
	seed?: boolean
	// Options for the Hyperswarm that links devices, such as a DHT of its own
	// for tests.
	swarm?: object
	// Leave out fetching and looking up missing covers on open, for tests
	// that count requests.
	lookups?: boolean
}

// How long a book Open Library had no cover for is left before it's looked up
// again, and the wait between searches when the app looks on its own.
const RETRY_AFTER = 30 * 24 * 60 * 60 * 1000
const PAUSE = 500

// Which drive this device has open, kept in a local core's user data: the
// store namespace it lives in, and the drive's block encryption key, which
// beedrive needs on every open for its blobs cores.
interface Current {
	name: string
	encryption: string
}

export default class HolebooksApp extends ReadyResource {
	dir: string
	seed: boolean
	store: Corestore | null = null
	db: DB | null = null
	devices: Devices
	// The folder this device keeps a copy of the library in, if any.
	folder: FolderSync
	// The backup zip being made, or last made.
	zip: ZipJob | null = null
	_local: any = null
	_current: Current | null = null
	lookups: boolean
	_lookup: Promise<unknown> = Promise.resolve()
	_finding = 0

	constructor(dir: string, opts: AppOptions = {}) {
		super()
		this.dir = dir
		this.seed = opts.seed !== false
		this.lookups = opts.lookups !== false
		this.devices = new Devices(this, { swarm: opts.swarm })
		this.folder = new FolderSync(this)
	}

	protected async _open(): Promise<void> {
		this.store = new Corestore(path.join(this.dir, 'corestore'))
		await this.store.ready()
		this._local = this.store.get({ name: 'holebooks-local' })
		await this._local.ready()

		const saved = await this._local.getUserData('library')
		if (saved) {
			this._current = JSON.parse(b4a.toString(saved))
			this.db = await openDrive(this.store, this._current!)
		} else {
			this.db = await this._create()
		}

		await this.devices.ready()
		await this.folder.ready()
		if (this.lookups) {
			migrateCoverImages(this.db).catch(console.error)
			this.findMissingCovers().catch(console.error)
		}
	}

	// Look up covers for books that have none, such as those imported before
	// imports did. A book Open Library had no cover for is left alone for a
	// month, unless `retry`; that's kept on this device only. One search at a
	// time: a second call waits for the first.
	async findMissingCovers(opts: { retry?: boolean } = {}): Promise<CoverSearch> {
		const last = this._lookup
		const run = last.catch(noop).then(() => this._findMissingCovers(opts.retry === true))
		this._lookup = run
		return this.track(run)
	}

	// Whether covers are being looked up now, so the shelf can show each one
	// as it arrives.
	get findingCovers(): boolean {
		return this._finding > 0
	}

	// Count a lookup, such as an import's, as running until it settles.
	track<T>(lookup: Promise<T>): Promise<T> {
		this._finding++
		const done = () => this._finding--
		lookup.then(done, done)
		return lookup
	}

	async _findMissingCovers(retry: boolean): Promise<CoverSearch> {
		const now = Date.now()
		const saved = await this._local.getUserData('cover-lookups')
		const tried: Record<string, number> = saved ? JSON.parse(b4a.toString(saved)) : {}
		const skip = new Set(
			retry ? [] : Object.keys(tried).filter((id) => now - tried[id] < RETRY_AFTER)
		)

		const result = await findMissingCovers(this.db!, {
			skip,
			pause: retry ? 0 : PAUSE,
			stopped: () => this.closing !== null
		})
		if (this.closing !== null) return result

		for (const id of result.missing) tried[id] = now
		await this._local.setUserData('cover-lookups', b4a.from(JSON.stringify(tried)))
		return result
	}

	// A new library on this device: the books from before beedrive if there
	// are any, else the sample books.
	async _create(): Promise<DB> {
		const current = { name: 'library', encryption: b4a.toString(crypto.randomBytes(32), 'hex') }
		const db = await openDrive(this.store!, current)

		const legacy = await readLegacy(this.store!)
		if (legacy.books.length > 0) {
			for (const book of legacy.books) await putBook(db, book)
			for (const cover of legacy.covers) await putCover(db, cover.id, cover.data, cover.contentType)
		} else if (this.seed) {
			await seedIfEmpty(db)
		}

		await this._save(current)
		return db
	}

	// Leave this device's library for a shared one, as a linked device.
	// `name` is the namespace _nextWriter() gave, whose writer was added. Gives
	// back the library this device had, for _adopt().
	async _switch(name: string, key: Uint8Array, encryption: string): Promise<DB> {
		const current = { name, encryption }
		const old = this.db!
		this.db = await openDrive(this.store!, current, key)
		await this._save(current)
		return old
	}

	// Copy the books only this device had into the shared library, so joining
	// loses nothing, then let the old one go. Once the shared library has
	// arrived from the device that added this one.
	async _adopt(old: DB): Promise<void> {
		const db = this.db!
		const have = new Set((await getAllBooks(db)).map((b) => b.id))
		for (const book of await getAllBooks(old)) {
			if (have.has(book.id)) continue
			await putBook(db, book)
			const cover = await old.entry('/covers/' + book.id)
			const data = cover && (await old.get(cover as never))
			if (data) await putCover(db, book.id, data, cover.value.metadata?.contentType)
		}
		await old.close()
		this.folder.sync().catch(noop)
	}

	// The store namespace a drive with no key would be created in: its local
	// writer's key is known before the drive's, so a device can ask to join
	// with it.
	async _nextWriter(): Promise<{ name: string; key: Uint8Array }> {
		const name = 'library-' + b4a.toString(crypto.randomBytes(8), 'hex')
		const core = this.store!.namespace(name).get({ name: 'local' })
		await core.ready()
		const key = core.key
		await core.close()
		return { name, key }
	}

	// The open drive's block encryption key, hex, for a device joining it.
	get encryption(): string {
		return this._current!.encryption
	}

	async _save(current: Current): Promise<void> {
		this._current = current
		await this._local.setUserData('library', b4a.from(JSON.stringify(current)))
	}

	protected async _close(): Promise<void> {
		await this.folder.close()
		await this.devices.destroy()
		if (this.db) await this.db.close()
		if (this._local) await this._local.close()
		if (this.store) await this.store.close()
	}
}

async function openDrive(store: Corestore, current: Current, key?: Uint8Array): Promise<DB> {
	const db = new Beedrive(store.namespace(current.name), {
		key,
		encryptionKey: b4a.from(current.encryption, 'hex')
	})
	await db.ready()
	return db
}

// HOLEBOOKS_DIR points the app at another library, so the end-to-end tests
// never touch the real one.
export function createApp(dir = path.join(storage.persistent(), 'holebooks')): HolebooksApp {
	return new HolebooksApp(dir)
}

function noop() {}
