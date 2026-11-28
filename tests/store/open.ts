// Opens the app's real storage in a folder of the test's own. This is the one
// file to change when the storage moves to beedrive.
import HolebooksApp from '../../src/lib/server/app.ts'
import type { Library, Opener } from './contract.ts'

let n = 0

export function opener(root: string): Opener {
	return {
		async open({ seed = false } = {}) {
			return openAt(`${root}/library-${++n}`, seed)
		}
	}
}

async function openAt(dir: string, seed: boolean): Promise<Library> {
	// Covers are fetched only when a case asks, so it can count the requests.
	const app = new HolebooksApp(dir, { seed, lookups: false })
	await app.ready()
	return {
		db: app.db!,
		async reopen() {
			await app.close()
			return openAt(dir, seed)
		},
		close: () => app.close()
	}
}
