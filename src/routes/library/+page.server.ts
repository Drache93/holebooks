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
		const data = await request.formData()
		const file = data.get('file')
		const pasted = String(data.get('text') ?? '').trim()
		const text = file instanceof File && file.size > 0 ? await file.text() : pasted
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
			return fail(500, { message: err instanceof Error ? err.message : 'Server error' })
		}
	}
}
