import type { PageServerLoad, Actions } from './$types'
import { fail, redirect } from '@sveltejs/kit'
import os from 'os'
import path from 'path'
import b4a from 'b4a'
import { getAllBooks } from '$lib/server/books'
import { importLibrary } from '$lib/server/library'
import { isZip, unpackBackup } from '$lib/server/backup'
import { ZipJob } from '$lib/server/zip'
import { parseLibrary, coversMessage, type ExportedBook } from '$lib/library'
import { pickerAvailable, pickFile, pickFolder, saveFile } from 'holebooks-file-picker'

// What the phone's file chooser offers: library files and backups, whatever
// type the app that holds them gives them.
const TYPES = ['application/json', 'application/zip', 'text/*', 'application/octet-stream']

export const load: PageServerLoad = async ({ locals }) => {
	await locals.app?.ready()
	const app = locals.app!
	return {
		count: (await getAllBooks(app.db!)).length,
		// The phone's web view has no file chooser, so the app shows Android's own.
		canPick: pickerAvailable(),
		folder: app.folder.status(),
		zip: app.zip?.status() ?? null,
		defaultFolder: defaultFolder()
	}
}

export const actions: Actions = {
	import: async ({ request, locals }) => {
		let data: FormData
		let file: Uint8Array | null
		try {
			data = await request.formData()
			file = await fileBytes(data.get('file'))
		} catch (err) {
			console.error('[import]', err)
			return fail(400, { message: `Couldn’t read the file: ${reason(err)}` })
		}
		const text = String(data.get('text') ?? '').trim()
		if (file === null && !text) return fail(400, { message: 'Choose a library file, or paste one' })
		return importFile(locals, file ?? b4a.from(text), data.get('replace') === 'on')
	},

	// Look up a cover for every book with none, including those Open Library
	// had nothing for before.
	covers: async ({ locals }) => {
		const { found, missing, failed } = await locals.app!.findMissingCovers({ retry: true })
		return { covers: coversMessage({ found, missing: missing.length, failed }) }
	},

	// Android's file chooser, then the file picked imported as above.
	pick: async ({ request, locals }) => {
		const data = await request.formData()
		let file
		try {
			file = await pickFile(TYPES)
		} catch (err) {
			console.error('[import]', err)
			return fail(500, { message: `Couldn’t open the file: ${reason(err)}` })
		}
		if (file === null) return { cancelled: true }
		if (file.data.byteLength === 0) return fail(400, { message: `${file.name} is empty` })
		return importFile(locals, file.data, data.get('replace') === 'on')
	},

	// Keep a copy of the library in a folder from now on: Documents; on Android
	// any folder the chooser offers, cloud apps' too; elsewhere one typed. The
	// first copy runs in the background; the page shows it.
	folder: async ({ request, locals }) => {
		const data = await request.formData()
		const folder = locals.app!.folder
		if (data.get('documents') === 'on') {
			// Documents/Holebooks, which the app can write to without asking.
			folder.start(defaultFolder()).catch(noop)
			return { syncing: true }
		}
		if (pickerAvailable()) {
			let picked
			try {
				picked = await pickFolder()
			} catch (err) {
				return fail(500, { folderMessage: `Couldn’t choose a folder: ${reason(err)}` })
			}
			if (picked === null) return { cancelled: true }
			// Written through Android's documents, so it works wherever the folder
			// lives, a cloud app included.
			folder.startTree(picked.uri, picked.name).catch(noop)
			return { syncing: true }
		}
		let dir = String(data.get('path') ?? '').trim()
		if (!dir) return fail(400, { folderMessage: 'Type the folder to keep the copy in' })
		if (dir.startsWith('~')) dir = path.join(os.homedir(), dir.slice(1))
		if (!path.isAbsolute(dir)) return fail(400, { folderMessage: 'Type the whole path, starting from /' })
		folder.start(dir).catch(noop)
		return { syncing: true }
	},

	syncFolder: async ({ locals }) => {
		locals.app!.folder.sync().catch(noop)
		return { syncing: true }
	},

	stopFolder: async ({ locals }) => {
		await locals.app!.folder.stop()
		return { stopped: true }
	},

	// Bring the library back from its folder.
	restoreFolder: async ({ request, locals }) => {
		const replace = (await request.formData()).get('replace') === 'on'
		const folder = locals.app!.folder
		if (!folder.on) return fail(400, { message: 'No folder is set up' })
		let books
		try {
			books = await folder.read()
		} catch (err) {
			return fail(400, { message: reason(err) })
		}
		return importBooks(locals, books, replace)
	},

	// Make the backup zip. On Android it's saved where the user picks; elsewhere
	// the page downloads it when it's ready.
	zip: async ({ locals }) => {
		const app = locals.app!
		if (!app.zip?.busy) app.zip = new ZipJob(app.db!, {
				save: pickerAvailable() ? saveFile : null,
				onchange: () => app.changed('backup')
			})
		return { zipping: true }
	}
}

// A backup zip, a library file, or its text, imported.
async function importFile(locals: App.Locals, data: Uint8Array, replace: boolean) {
	let books
	try {
		books = isZip(data) ? unpackBackup(data) : parseLibrary(b4a.toString(data).trim())
	} catch (err) {
		return fail(400, { message: (err as Error).message })
	}
	return importBooks(locals, books, replace)
}

async function importBooks(locals: App.Locals, books: ExportedBook[], replace: boolean) {
	let result
	try {
		result = await importLibrary(locals.app!.db!, books, { replace })
		locals.app!.track(result.covers)
	} catch (err) {
		console.error('[import]', err)
		return fail(500, { message: `The import stopped: ${reason(err)}` })
	}
	// Back to the shelf, which says what came in.
	redirect(303, `/shelf?added=${result.added}&updated=${result.updated}`)
}

// Where the folder field starts: Documents, on the phone or in the home folder.
function defaultFolder(): string {
	return pickerAvailable() ? '/storage/emulated/0/Documents' : path.join(os.homedir(), 'Documents')
}

// The bytes of an uploaded file, or null if none was chosen. Not `instanceof
// File`: Bare, which the app runs on, has no File global, only what
// formData() returns.
async function fileBytes(value: FormDataEntryValue | null): Promise<Uint8Array | null> {
	if (value === null || typeof value === 'string') return null
	if (!value.size) return null
	return new Uint8Array(await value.arrayBuffer())
}

function reason(err: unknown): string {
	return err instanceof Error ? err.message : String(err)
}

function noop() {}
