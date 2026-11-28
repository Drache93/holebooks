import type { PageServerLoad, Actions } from './$types'
import { fail, redirect } from '@sveltejs/kit'
import { getAllBooks } from '$lib/server/books'
import { importLibrary } from '$lib/server/library'
import { parseLibrary, coversMessage } from '$lib/library'
import { pickerAvailable, pickFile } from 'holebooks-file-picker'
import b4a from 'b4a'

// What the phone's file chooser offers: library files, whatever type the app
// that holds them gives them.
const TYPES = ['application/json', 'text/*', 'application/octet-stream']

export const load: PageServerLoad = async ({ locals }) => {
	await locals.app?.ready()
	// The phone's web view has no file chooser, so the app shows Android's own.
	return { count: (await getAllBooks(locals.app!.db!)).length, canPick: pickerAvailable() }
}

export const actions: Actions = {
	import: async ({ request, locals }) => {
		let data: FormData
		let text: string
		try {
			data = await request.formData()
			text = (await fileText(data.get('file'))) || String(data.get('text') ?? '').trim()
		} catch (err) {
			console.error('[import]', err)
			return fail(400, { message: `Couldn’t read the file: ${reason(err)}` })
		}
		if (!text) return fail(400, { message: 'Choose a library file, or paste one' })
		return importText(locals, text, data.get('replace') === 'on')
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
		const text = b4a.toString(file.data).trim()
		if (!text) return fail(400, { message: `${file.name} is empty` })
		return importText(locals, text, data.get('replace') === 'on')
	}
}

async function importText(locals: App.Locals, text: string, replace: boolean) {
	let books
	try {
		books = parseLibrary(text)
	} catch (err) {
		return fail(400, { message: (err as Error).message })
	}

	let result
	try {
		result = await importLibrary(locals.app!.db!, books, { replace })
		locals.app!.track(result.covers)
	} catch (err) {
		console.error('[import]', err)
		return fail(500, { message: `The import stopped: ${reason(err)}` })
	}
	// Back to the shelf, which says what came in.
	redirect(303, `/?added=${result.added}&updated=${result.updated}`)
}

// The text of an uploaded file, or '' if none was chosen. Not `instanceof File`:
// Bare, which the app runs on, has no File global, only what formData() returns.
async function fileText(value: FormDataEntryValue | null): Promise<string> {
	if (value === null || typeof value === 'string') return ''
	if (!value.size) return ''
	return (await value.text()).trim()
}

function reason(err: unknown): string {
	return err instanceof Error ? err.message : String(err)
}
