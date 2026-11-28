// Making the backup zip in the background, so the page can show how far it's
// got: packing each book, then on Android the save screen, where the user
// picks where it goes. Elsewhere the page downloads it once it's ready.
import type { DB } from './app.ts'
import { packBackup, backupFileName, ZIP_TYPE } from './backup.ts'

export type ZipState = 'packing' | 'saving' | 'ready' | 'saved' | 'cancelled' | 'failed'

export interface ZipStatus {
	state: ZipState
	// Books packed so far, of all of them.
	done: number
	total: number
	name: string
	error: string | null
}

// Shows the save screen and writes the zip there: the name it got, or null if
// the user backed out.
export type Save = (name: string, type: string, data: Uint8Array) => Promise<{ name: string } | null>

export class ZipJob {
	state: ZipState = 'packing'
	done = 0
	total = 0
	name: string
	error: string | null = null
	// The zip, once packed, for the download.
	data: Uint8Array | null = null
	finished: Promise<void>

	constructor(db: DB, opts: { save?: Save | null; now?: Date } = {}) {
		this.name = backupFileName(opts.now)
		this.finished = this._run(db, opts.save ?? null)
	}

	get busy(): boolean {
		return this.state === 'packing' || this.state === 'saving'
	}

	status(): ZipStatus {
		const { state, done, total, name, error } = this
		return { state, done, total, name, error }
	}

	async _run(db: DB, save: Save | null): Promise<void> {
		try {
			this.data = await packBackup(db, (done, total) => {
				this.done = done
				this.total = total
			})
			if (save === null) {
				this.state = 'ready'
				return
			}
			this.state = 'saving'
			const saved = await save(this.name, ZIP_TYPE, this.data)
			if (saved === null) {
				this.state = 'cancelled'
			} else {
				this.name = saved.name
				this.state = 'saved'
			}
		} catch (err) {
			this.state = 'failed'
			this.error = (err as Error).message
		}
	}
}
