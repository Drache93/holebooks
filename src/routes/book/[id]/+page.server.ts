import type { PageServerLoad, Actions } from './$types'
import { getBook, updateBook, deleteBook, setCover } from '$lib/server/books'
import { imageType } from '$lib/server/image'
import b4a from 'b4a'
import { pickerAvailable } from 'holebooks-file-picker'
import { error, fail } from '@sveltejs/kit'

export const load: PageServerLoad = async ({ params, locals }) => {
	await locals.app?.ready()
	const book = await getBook(locals.app!.db!, params.id)
	if (!book) error(404, 'Book not found')
	// The phone's web view has no file chooser or camera, so the app opens Android's.
	return { book, canPick: pickerAvailable() }
}

// A patch where null removes the field.
type Patch = Parameters<typeof updateBook>[2]

// The page shrinks a photo before sending it, so this only stops a mistake.
const MAX_COVER = 15 * 1024 * 1024

function today() {
	return new Date().toISOString().slice(0, 10)
}


export const actions: Actions = {
	updateProgress: async ({ params, request, locals }) => {
		try {
			const data = await request.formData()
			const db = locals.app!.db!
			const book = await getBook(db, params.id)
			if (!book) return fail(404, { message: 'Not found' })

			const raw = data.get('pagesRead')
			const pct = data.get('progressPct')

			let pagesRead: number | undefined
			let progress: number

			if (raw !== null && raw !== '') {
				pagesRead = Number(raw)
				if (isNaN(pagesRead) || pagesRead < 0) return fail(400, { message: 'Invalid pages' })
				const total = book.totalPages ?? 0
				if (total > 0) pagesRead = Math.min(pagesRead, total)
				progress = total > 0 ? Math.min(100, Math.round((pagesRead / total) * 100)) : 0
			} else {
				progress = Math.min(100, Math.max(0, Number(pct) || 0))
			}

			await updateBook(db, params.id, { pagesRead, progress })
			return { ok: true }
		} catch (err: unknown) {
			console.error('[updateProgress]', err)
			return fail(500, { message: err instanceof Error ? err.message : 'Server error' })
		}
	},

	startReading: async ({ params, locals }) => {
		try {
			const db = locals.app!.db!
			const book = await getBook(db, params.id)
			if (!book) return fail(404, { message: 'Not found' })
			// A paused book carries on where it was; a finished one starts over.
			const again = book.status === 'read'
			await updateBook(db, params.id, {
				status: 'reading',
				progress: again ? 0 : book.progress,
				pagesRead: again ? 0 : (book.pagesRead ?? 0),
				dateStarted: today()
			})
			return { ok: true }
		} catch (err: unknown) {
			console.error('[startReading]', err)
			return fail(500, { message: err instanceof Error ? err.message : 'Server error' })
		}
	},

	stopReading: async ({ params, locals }) => {
		try {
			// Keeps the page reached, so starting again carries on from there.
			await updateBook(locals.app!.db!, params.id, { status: 'planned' })
			return { ok: true }
		} catch (err: unknown) {
			console.error('[stopReading]', err)
			return fail(500, { message: err instanceof Error ? err.message : 'Server error' })
		}
	},

	markRead: async ({ params, request, locals }) => {
		try {
			const data = await request.formData()
			const rating = Number(data.get('rating')) || undefined
			const dateRead = String(data.get('dateRead') || '').trim() || today()
			// A line written on finishing goes after any notes the book has.
			const note = String(data.get('notes') ?? '').trim()
			const db = locals.app!.db!
			const book = await getBook(db, params.id)
			if (!book) return fail(404, { message: 'Not found' })
			await updateBook(db, params.id, {
				status: 'read',
				progress: 100,
				// Every page counts towards the year, however far the logger got.
				pagesRead: book.totalPages ?? book.pagesRead,
				dateRead,
				rating,
				notes: note ? [book.notes, note].filter(Boolean).join('\n\n') : undefined
			})
			return { ok: true }
		} catch (err: unknown) {
			console.error('[markRead]', err)
			return fail(500, { message: err instanceof Error ? err.message : 'Server error' })
		}
	},

	saveNotes: async ({ params, request, locals }) => {
		try {
			const data = await request.formData()
			const notes = String(data.get('notes') ?? '').trim()
			// null clears a field; undefined would leave the old notes.
			await updateBook(locals.app!.db!, params.id, { notes: notes || null } as Patch)
			return { ok: true }
		} catch (err: unknown) {
			console.error('[saveNotes]', err)
			return fail(500, { message: err instanceof Error ? err.message : 'Server error' })
		}
	},

	setRating: async ({ params, request, locals }) => {
		try {
			const data = await request.formData()
			const rating = Number(data.get('rating'))
			if (!Number.isInteger(rating) || rating < 1 || rating > 5)
				return fail(400, { message: 'Invalid rating' })
			await updateBook(locals.app!.db!, params.id, { rating })
			return { ok: true }
		} catch (err: unknown) {
			console.error('[setRating]', err)
			return fail(500, { message: err instanceof Error ? err.message : 'Server error' })
		}
	},

	editDetails: async ({ params, request, locals }) => {
		try {
			const data = await request.formData()
			const title = String(data.get('title') ?? '').trim()
			const author = String(data.get('author') ?? '').trim()
			if (!title || !author) return fail(400, { message: 'Title and author are required' })

			// An emptied genre or page count is removed (null), not ignored.
			const genre = String(data.get('genre') ?? '').trim() || null
			const totalPages = Math.floor(Number(data.get('totalPages'))) || null
			if (totalPages !== null && totalPages < 0)
				return fail(400, { message: 'Invalid page count' })
			const patch: Record<string, unknown> = { title, author, genre, totalPages }
			const dateRead = String(data.get('dateRead') ?? '').trim()
			if (dateRead) patch.dateRead = dateRead
			await updateBook(locals.app!.db!, params.id, patch as Patch)
			return { ok: true }
		} catch (err: unknown) {
			console.error('[editDetails]', err)
			return fail(500, { message: err instanceof Error ? err.message : 'Server error' })
		}
	},

	setCover: async ({ params, request, locals }) => {
		let bytes: Uint8Array
		try {
			// Not `instanceof File`: Bare has no File global.
			const photo = (await request.formData()).get('cover')
			if (photo === null || typeof photo === 'string' || !photo.size)
				return fail(400, { message: 'Choose a photo for the cover' })
			if (photo.size > MAX_COVER)
				return fail(400, { message: 'That photo is too big. Use one under 15 MB' })
			bytes = b4a.from(await photo.arrayBuffer())
		} catch (err: unknown) {
			console.error('[setCover]', err)
			return fail(400, { message: 'Couldn’t read that photo' })
		}
		const type = imageType(bytes)
		if (!type)
			return fail(400, { message: 'That isn’t a photo the app can show. Use a JPEG, PNG or WebP' })
		try {
			const book = await setCover(locals.app!.db!, params.id, bytes, type)
			if (!book) return fail(404, { message: 'Not found' })
			return { ok: true }
		} catch (err: unknown) {
			console.error('[setCover]', err)
			return fail(500, { message: err instanceof Error ? err.message : 'Server error' })
		}
	},

	delete: async ({ params, locals }) => {
		try {
			await deleteBook(locals.app!.db!, params.id)
		} catch (err: unknown) {
			console.error('[delete]', err)
			return fail(500, { message: err instanceof Error ? err.message : 'Server error' })
		}
		return { deleted: true }
	}
}
