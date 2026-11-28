import type { Actions } from './$types'
import { createBook } from '$lib/server/books'
import { fail } from '@sveltejs/kit'

export const actions: Actions = {
	default: async ({ request, locals }) => {
		await locals.app?.ready()
		const db = locals.app!.db!
		const data = await request.formData()

		const title = String(data.get('title') ?? '').trim()
		const author = String(data.get('author') ?? '').trim()
		const status = String(data.get('status') ?? 'planned')

		if (!title) return fail(400, { error: 'Title is required' })
		if (!author) return fail(400, { error: 'Author is required' })
		if (!['reading', 'read', 'planned'].includes(status))
			return fail(400, { error: 'Invalid status' })

		const totalPages = Number(data.get('totalPages')) || undefined
		const genre = String(data.get('genre') ?? '').trim() || undefined
		const isbn = String(data.get('isbn') ?? '').trim() || undefined
		const coverUrl = String(data.get('coverUrl') ?? '').trim() || undefined

		const today = new Date().toISOString().slice(0, 10)
		const finished = String(data.get('dateRead') ?? '').trim() || today
		const book = await createBook(
			db,
			{
				title,
				author,
				status: status as 'reading' | 'read' | 'planned',
				progress: status === 'read' ? 100 : 0,
				// A book already read needs a finish date (today unless given), or
				// it would show in no year on the shelf.
				pagesRead: status === 'read' ? totalPages : undefined,
				dateRead: status === 'read' ? finished : undefined,
				dateStarted: status === 'reading' ? today : undefined,
				totalPages,
				genre,
				isbn,
				coverUrl
			},
			{ cover: false }
		)

		// The page stays on the form, for the next book, with a note that opens
		// this one. Its cover comes in the background, as Open Library can take
		// seconds, and the note shows it once it's here.
		locals.app!.fetchCover(book).catch(console.error)
		return { added: { id: book.id, title: book.title } }
	}
}
