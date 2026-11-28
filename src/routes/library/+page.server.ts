import type { PageServerLoad, Actions } from './$types'
import { fail } from '@sveltejs/kit'
import { getAllBooks } from '$lib/server/books'
import { importLibrary } from '$lib/server/library'
import { parseLibrary } from '$lib/library'

export const load: PageServerLoad = async ({ locals }) => {
	await locals.app?.ready()
	return { count: (await getAllBooks(locals.app!.db!)).length }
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

		let books
		try {
			books = parseLibrary(text)
		} catch (err) {
			return fail(400, { message: (err as Error).message })
		}

		try {
			const replace = data.get('replace') === 'on'
			const result = await importLibrary(locals.app!.db!, books, { replace })
			return { imported: true, ...result }
		} catch (err) {
			console.error('[import]', err)
			return fail(500, { message: `The import stopped: ${reason(err)}` })
		}
	}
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
