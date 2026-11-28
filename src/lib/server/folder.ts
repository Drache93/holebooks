// Keeping a copy of the library in a folder, as plain files: books as JSON
// under books/, covers as images under covers/. The folder is the user's: a
// backup they can see, copy and sync with anything. It's a mirror one way,
// from the library to the folder, refreshed whenever the library changes,
// so a file changed or added in the folder is put back as the library has it.
import Localdrive from 'localdrive'
import path from 'path'
import b4a from 'b4a'
import type HolebooksApp from './app.ts'
import type { DB } from './app.ts'
import { parseLibrary, type ExportedBook } from '../library.ts'

export type FolderState = 'off' | 'syncing' | 'synced' | 'failed'

export interface FolderStatus {
	path: string | null
	state: FolderState
	// Files compared so far, of those in the library, while syncing.
	done: number
	total: number
	lastSynced: number | null
	error: string | null
}

// How often the library is checked for changes. A burst of changes is one
// sync.
const SETTLE = 1500

export default class FolderSync {
	app: HolebooksApp
	path: string | null = null
	state: FolderState = 'off'
	done = 0
	total = 0
	lastSynced: number | null = null
	error: string | null = null
	settle: number
	_running: Promise<void> | null = null
	_again = false
	_timer: ReturnType<typeof setInterval> | null = null
	_db: DB | null = null
	// The library's version the folder was last brought up to.
	_version = ''

	constructor(app: HolebooksApp, opts: { settle?: number } = {}) {
		this.app = app
		this.settle = opts.settle ?? SETTLE
	}

	// Picks up the folder this device synced to last time.
	async ready(): Promise<void> {
		const saved = await this.app._local.getUserData('folder')
		if (!saved) return
		this.path = JSON.parse(b4a.toString(saved)).path
		this._watch()
		this.sync().catch(noop)
	}

	// Sync to `dir` from now on: into it if it's called Holebooks, else into a
	// Holebooks folder inside it, so nothing else there is touched. Resolves
	// after the first sync.
	async start(dir: string): Promise<void> {
		this.path = path.basename(dir) === 'Holebooks' ? dir : path.join(dir, 'Holebooks')
		await this.app._local.setUserData('folder', b4a.from(JSON.stringify({ path: this.path })))
		this.lastSynced = null
		this._watch()
		await this.sync()
	}

	// Stop syncing. The folder and its files stay.
	async stop(): Promise<void> {
		this._unwatch()
		this.path = null
		this.state = 'off'
		this.error = null
		await this.app._local.setUserData('folder', null)
	}

	// Bring the folder up to date. A sync asked for while one runs happens
	// once more after it.
	async sync(): Promise<void> {
		if (this.path === null) return
		if (this._running !== null) {
			this._again = true
			return this._running
		}
		this._running = this._loop()
		try {
			await this._running
		} finally {
			this._running = null
		}
	}

	status(): FolderStatus {
		const { path, state, done, total, lastSynced, error } = this
		return { path, state, done, total, lastSynced, error }
	}

	async close(): Promise<void> {
		this._unwatch()
		if (this._running) await this._running.catch(noop)
	}

	async _loop(): Promise<void> {
		do {
			this._again = false
			await this._mirror()
		} while (this._again && this.path !== null)
	}

	async _mirror(): Promise<void> {
		const db = this.app.db!
		if (this._db !== db) this._watch()
		const version = versionOf(db)
		this.state = 'syncing'
		this.error = null
		this.done = 0
		this.total = 0
		for await (const _ of db.list('/', { recursive: true }) as AsyncIterable<unknown>) this.total++

		const out = new Localdrive(this.path!)
		try {
			const mirror = db.mirror(out, { prune: true })
			for await (const _ of mirror) this.done = mirror.count.files
			await mirror.done()
			this.done = this.total
			this._version = version
			this.state = 'synced'
			this.lastSynced = Date.now()
		} catch (err) {
			this.state = 'failed'
			this.error = (err as Error).message
			throw err
		} finally {
			await out.close()
		}
	}

	// Follow the open library's changes, made here or arriving from another
	// device, and after joining another library.
	_watch(): void {
		this._unwatch()
		this._db = this.app.db
		this._timer = setInterval(() => {
			if (this._running === null && this.state !== 'failed' && versionOf(this.app.db!) !== this._version) {
				this.sync().catch(noop)
			}
		}, this.settle)
	}

	_unwatch(): void {
		if (this._timer !== null) clearInterval(this._timer)
		this._timer = null
		this._db = null
	}
}

// The books in a folder this app synced to, covers included, as Import takes
// them. Throws an Error that names the problem.
export async function readFolder(dir: string): Promise<ExportedBook[]> {
	const drive = new Localdrive(dir)
	try {
		const books: unknown[] = []
		for await (const entry of drive.list('/books') as AsyncIterable<{ key: string }>) {
			if (!entry.key.endsWith('.json')) continue
			const book = JSON.parse(b4a.toString((await drive.get(entry.key))!))
			const image = await drive.get(`/covers/${book.id}`)
			if (image) book.cover = { contentType: imageType(image), data: b4a.toString(image, 'base64') }
			books.push(book)
		}
		if (books.length === 0) throw new Error(`There are no Holebooks books in ${dir}`)
		return parseLibrary(JSON.stringify(books))
	} finally {
		await drive.close()
	}
}

// A cover's type from its first bytes: a folder keeps no types.
export function imageType(data: Uint8Array): string {
	if (data[0] === 0x89 && data[1] === 0x50) return 'image/png'
	if (data[0] === 0x47 && data[1] === 0x49) return 'image/gif'
	if (data[0] === 0x52 && data[1] === 0x49 && data[8] === 0x57) return 'image/webp'
	return 'image/jpeg'
}

// The library's head, as text to compare: it changes with every write.
function versionOf(db: DB): string {
	const head = db.version as { length: number; key: Uint8Array } | null
	return head ? `${b4a.toString(head.key, 'hex')}:${head.length}` : ''
}

function noop() {}
