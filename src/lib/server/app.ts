import ReadyResource from 'ready-resource'
import HyperDB from 'hyperdb'
import Corestore from 'corestore'
import Hyperbee from 'hyperbee2'
import def from '../../../spec/hyperdb/index.js'
import storage from 'bare-storage'
import path from 'path'
import { seedIfEmpty, migrateCoverImages } from './books.ts'

export type DB = ReturnType<typeof HyperDB.bee2>

export interface AppOptions {
	// Leave the seed books out, for tests that want an empty library.
	seed?: boolean
}

export default class HolebooksApp extends ReadyResource {
	dir: string
	seed: boolean
	store: Corestore | null = null
	bee: Hyperbee | null = null
	db: DB | null = null

	constructor(dir: string, opts: AppOptions = {}) {
		super()
		this.dir = dir
		this.seed = opts.seed !== false
	}

	protected async _open(): Promise<void> {
		this.store = new Corestore(path.join(this.dir, 'corestore'))
		await this.store.ready()
		this.bee = new Hyperbee(this.store, { name: 'holebooks-db' })
		this.db = HyperDB.bee2(this.bee, def)
		await this.db.ready()
		if (this.seed) await seedIfEmpty(this.db)
		migrateCoverImages(this.db).catch(console.error)
	}

	protected async _close(): Promise<void> {
		if (this.db) await this.db.close()
		if (this.store) await this.store.close()
	}
}

// HOLEBOOKS_DIR points the app at another library, so the end-to-end tests
// never touch the real one.
export function createApp(dir = path.join(storage.persistent(), 'holebooks')): HolebooksApp {
	return new HolebooksApp(dir)
}
