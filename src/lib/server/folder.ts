// Keeping a copy of the library in a folder, as plain files: books as JSON
// under books/, covers as images under covers/. The folder is the user's: a
// backup they can see, copy and sync with anything. It's a mirror one way,
// from the library to the folder, refreshed whenever the library changes,
// so a file changed or added in the folder is put back as the library has it.
//
// The folder is a path on disk, or on Android a folder chosen by its tree URI,
// written through Android's documents: that's how a copy reaches a cloud app
// such as Google Drive or Proton Drive.
import Localdrive from 'localdrive'
import path from 'path'
import b4a from 'b4a'
import { docs as androidDocs, type Docs } from 'holebooks-file-picker'
import type HolebooksApp from './app.ts'
import type { DB, Change } from './app.ts'

interface Entry {
	key: string
	value: {
		inline?: { data: Uint8Array } | null
		blob?: unknown
		metadata?: unknown
	}
}
import { parseLibrary, type ExportedBook } from '../library.ts'

export type FolderState = 'off' | 'syncing' | 'synced' | 'failed'

export interface FolderStatus {
	// Where the copy is, as the page shows it.
	path: string | null
	state: FolderState
	// Files compared so far, of those in the library, while syncing.
	done: number
	total: number
	lastSynced: number | null
	error: string | null
}

// What the copy holds in a folder chosen by URI: it goes straight into the
// folder chosen, and only these are ever written or removed there.
const PARTS = ['books', 'covers']

// How long after the library's last change a sync starts, so a burst of
// changes is one sync.
const SETTLE = 1500

// A chosen folder, by its tree URI, and what to call it.
export interface TreeFolder {
	uri: string
	name: string
}

export default class FolderSync {
	app: HolebooksApp
	// A folder on disk, or one chosen by its tree URI.
	path: string | null = null
	tree: TreeFolder | null = null
	docs: Docs | null
	state: FolderState = 'off'
	done = 0
	total = 0
	lastSynced: number | null = null
	error: string | null = null
	settle: number
	_running: Promise<void> | null = null
	_again = false
	_timer: ReturnType<typeof setTimeout> | null = null
	_watching = false
	_onchanged: (what: Change) => void
	// The library's version the folder was last brought up to.
	_version = ''
	// What a tree folder holds, by library key, as last written: a stamp of
	// each entry, or '' for a file found there and not yet compared.
	_written: Map<string, string> | null = null

	constructor(app: HolebooksApp, opts: { settle?: number; docs?: Docs | null } = {}) {
		this.app = app
		this.settle = opts.settle ?? SETTLE
		this.docs = opts.docs === undefined ? androidDocs : opts.docs
		this._onchanged = (what) => {
			if (what === 'library') this._later()
		}
	}

	get on(): boolean {
		return this.path !== null || this.tree !== null
	}

	// Picks up the folder this device synced to last time.
	async ready(): Promise<void> {
		const saved = await this.app._local.getUserData('folder')
		if (!saved) return
		const { path, tree } = JSON.parse(b4a.toString(saved))
		this.path = path ?? null
		this.tree = tree ?? null
		this._watch()
		this.sync().catch(noop)
	}

	// Sync to `dir` from now on: into it if it's called Holebooks, else into a
	// Holebooks folder inside it, so nothing else there is touched. Resolves
	// after the first sync.
	async start(dir: string): Promise<void> {
		await this._begin(path.basename(dir) === 'Holebooks' ? dir : path.join(dir, 'Holebooks'), null)
	}

	// The same for a folder chosen by its tree URI, as pickFolder() gives it,
	// and what the chooser called it. The copy goes straight into it, as the
	// user chose or made it for this; only its books/ and covers/ are touched.
	async startTree(uri: string, name: string | null = null): Promise<void> {
		await this._begin(null, { uri, name: name ?? treeName(uri) })
	}

	async _begin(dir: string | null, tree: TreeFolder | null): Promise<void> {
		this.path = dir
		this.tree = tree
		this._written = null
		await this.app._local.setUserData('folder', b4a.from(JSON.stringify({ path: dir, tree })))
		this.lastSynced = null
		this._watch()
		await this.sync()
	}

	// Stop syncing. The folder and its files stay.
	async stop(): Promise<void> {
		this._unwatch()
		// A copy under way finishes first, so it doesn't report on a folder
		// that's no longer kept.
		if (this._running) await this._running.catch(noop)
		this._unwatch()
		this.path = null
		this.tree = null
		this._written = null
		this.state = 'off'
		this.error = null
		this._changed()
		await this.app._local.setUserData('folder', null)
	}

	// Bring the folder up to date. A sync asked for while one runs happens
	// once more after it.
	async sync(): Promise<void> {
		if (!this.on) return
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
		const { state, done, total, lastSynced, error } = this
		const where = this.tree ? this.tree.name : this.path
		return { path: where, state, done, total, lastSynced, error }
	}

	// The books in the folder, as Import takes them.
	async read(): Promise<ExportedBook[]> {
		if (this.tree) return readTree(this.docs!, this.tree.uri, this.tree.name)
		return readFolder(this.path!)
	}

	async close(): Promise<void> {
		this._unwatch()
		if (this._running) await this._running.catch(noop)
	}

	async _loop(): Promise<void> {
		do {
			this._again = false
			await this._mirror()
		} while (this._again && this.on)
	}

	async _mirror(): Promise<void> {
		const db = this.app.db!
		const version = versionOf(db)
		this.state = 'syncing'
		this.error = null
		this.done = 0
		this.total = 0
		const entries: Entry[] = []
		for await (const entry of db.list('/', { recursive: true }) as AsyncIterable<Entry>) entries.push(entry)
		this.total = entries.length
		this._changed()

		try {
			if (this.tree) await this._copyToTree(db, this.tree.uri, entries)
			else await this._copyToPath(db, this.path!)
			this.done = this.total
			this._version = version
			this.state = 'synced'
			this.lastSynced = Date.now()
			this._changed()
		} catch (err) {
			this.state = 'failed'
			this.error = (err as Error).message
			this._changed()
			throw err
		}
	}

	async _copyToPath(db: DB, dir: string): Promise<void> {
		const out = new Localdrive(dir)
		try {
			const mirror = db.mirror(out, { prune: true })
			for await (const _ of mirror) {
				this.done = mirror.count.files
				this._changed()
			}
			await mirror.done()
		} finally {
			await out.close()
		}
	}

	// Writes what changed since the last copy, and removes what the library no
	// longer has. What's there is listed once, so files left from before are
	// compared too.
	async _copyToTree(db: DB, uri: string, entries: Entry[]): Promise<void> {
		const docs = this.docs!
		if (this._written === null) {
			this._written = new Map()
			for (const part of PARTS) {
				for (const file of await docs.list(uri, part)) this._written.set(`/${part}/${file}`, '')
			}
		}
		const written = this._written
		const keys = new Set<string>()
		for (const entry of entries) {
			keys.add(entry.key)
			const stamp = stampOf(entry)
			if (written.get(entry.key) !== stamp) {
				const data = entry.value.inline ? entry.value.inline.data : await db.get(entry.key)
				if (data) {
					await docs.write(uri, entry.key.slice(1), data)
					written.set(entry.key, stamp)
				}
			}
			this.done++
			this._changed()
		}
		for (const key of [...written.keys()]) {
			if (keys.has(key)) continue
			await docs.delete(uri, key.slice(1))
			written.delete(key)
		}
	}

	// Follow the open library's changes, made here or arriving from another
	// device, and after joining another library: the app says when.
	_watch(): void {
		if (this._watching) return
		this._watching = true
		this.app.on('changed', this._onchanged)
	}

	_unwatch(): void {
		this._watching = false
		this.app.off('changed', this._onchanged)
		if (this._timer !== null) clearTimeout(this._timer)
		this._timer = null
	}

	// The page showing the copy hears how far it's got.
	_changed(): void {
		this.app.changed('backup')
	}

	// A sync once the library has been still for `settle`.
	_later(): void {
		if (this._timer !== null) clearTimeout(this._timer)
		this._timer = setTimeout(() => {
			this._timer = null
			if (this.state !== 'failed' && versionOf(this.app.db!) !== this._version) this.sync().catch(noop)
		}, this.settle)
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

// The same from a folder chosen by its tree URI.
export async function readTree(docs: Docs, uri: string, name = 'the folder'): Promise<ExportedBook[]> {
	const books: unknown[] = []
	for (const file of await docs.list(uri, 'books')) {
		if (!file.endsWith('.json')) continue
		const data = await docs.read(uri, `books/${file}`)
		if (!data) continue
		const book = JSON.parse(b4a.toString(data))
		const image = await docs.read(uri, `covers/${book.id}`)
		if (image) book.cover = { contentType: imageType(image), data: b4a.toString(image, 'base64') }
		books.push(book)
	}
	if (books.length === 0) throw new Error(`There are no Holebooks books in ${name}`)
	return parseLibrary(JSON.stringify(books))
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

// What changes when an entry's file does: its inline bytes, or where its blob
// is and how big.
function stampOf(entry: Entry): string {
	const { inline, blob, metadata } = entry.value
	if (inline) return 'i' + b4a.toString(inline.data, 'hex')
	return 'b' + JSON.stringify({ blob, metadata })
}

// A chosen folder's name, from its tree URI: "primary:Documents/Backups" is
// "Backups", a cloud folder's ID its last part.
export function treeName(uri: string): string {
	const m = /\/tree\/([^/]+)/.exec(uri)
	const id = m ? decodeURIComponent(m[1]) : uri
	const parts = id.split(/[:/]/).filter(Boolean)
	return parts.length > 1 ? parts[parts.length - 1] : 'the chosen folder'
}

function noop() {}
