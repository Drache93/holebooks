import type { DB } from '$lib/server/app'
import type { Book } from '$lib/types'
import {
	getAllBooks,
	getBook,
	getCoverImage,
	cacheCoverImage,
	putBook,
	putCover,
	updateBook,
	deleteBook
} from '$lib/server/books'
import b4a from 'b4a'
import { libraryFile, planImport, type ExportedBook, type LibraryFile } from '$lib/library'

export interface ImportResult {
	added: number
	updated: number
}

export async function exportLibrary(db: DB): Promise<LibraryFile> {
	const books: ExportedBook[] = []
	for (const book of await getAllBooks(db)) {
		const cover = await getCoverImage(db, book.id)
		const clean = Object.fromEntries(
			Object.entries(book).filter(([, v]) => v !== undefined)
		) as ExportedBook
		if (cover) {
			clean.cover = { contentType: cover.contentType, data: cover.data.toString('base64') }
		}
		books.push(clean)
	}
	return libraryFile(books)
}

// Adds the file's books to the shelf, updating any already there (same id, or same
// title and author). With replace, the shelf is emptied first.
export async function importLibrary(
	db: DB,
	incoming: ExportedBook[],
	opts: { replace?: boolean } = {}
): Promise<ImportResult> {
	if (opts.replace) await clearLibrary(db)

	const plan = planImport(opts.replace ? [] : await getAllBooks(db), incoming)
	const toFetch: Book[] = []

	for (const book of [...plan.creates, ...plan.updates]) {
		const { cover, ...fields } = book
		const row: Book = { ...fields, id: fields.id || crypto.randomUUID() }
		// A cover in the file may be a photo with no address of its own.
		if (cover) row.coverVersion ??= Date.now()
		// A book already on the shelf is patched, never written whole, so a change
		// another device made to a field the file doesn't set survives.
		if (await getBook(db, row.id)) await updateBook(db, row.id, row)
		else await putBook(db, row)
		if (cover) {
			await putCover(db, row.id, b4a.from(cover.data, 'base64'), cover.contentType)
		} else if (row.coverUrl && !(await getCoverImage(db, row.id))) {
			toFetch.push(row)
		}
	}

	// Covers named by URL are fetched after the import returns, as adding a book does.
	Promise.all(toFetch.map((b) => cacheCoverImage(db, b.id, b.coverUrl!))).catch(console.error)

	return { added: plan.creates.length, updated: plan.updates.length }
}

async function clearLibrary(db: DB): Promise<void> {
	for (const book of await getAllBooks(db)) await deleteBook(db, book.id)
}
