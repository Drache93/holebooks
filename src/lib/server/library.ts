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
import { findCover, sources } from '$lib/server/openlibrary'
import b4a from 'b4a'
import { libraryFile, planImport, type ExportedBook, type LibraryFile } from '$lib/library'

export interface ImportResult {
	added: number
	updated: number
	// Resolves once covers for the imported books have been fetched, or looked
	// for. The import doesn't wait for it.
	covers: Promise<void>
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
	const toFind: Book[] = []

	for (const book of [...plan.creates, ...plan.updates]) {
		const { cover, ...fields } = book
		const row: Book = { ...fields, id: fields.id || crypto.randomUUID() }
		// A cover in the file may be a photo with no address of its own.
		if (cover && !row.coverUrl) row.coverVersion ??= Date.now()
		// A book already on the shelf is patched, never written whole, so a change
		// another device made to a field the file doesn't set survives.
		if (await getBook(db, row.id)) await updateBook(db, row.id, row)
		else await putBook(db, row)
		if (cover) {
			await putCover(db, row.id, b4a.from(cover.data, 'base64'), cover.contentType)
		} else if (row.coverUrl && !(await getCoverImage(db, row.id))) {
			toFetch.push(row)
		} else if (!row.coverUrl && !(await getCoverImage(db, row.id))) {
			toFind.push(row)
		}
	}

	// Covers are fetched after the import returns, as adding a book does: by URL
	// when the file names one, else looked up on Open Library by title and author.
	const covers = Promise.all([
		...toFetch.map((b) => cacheCoverImage(db, b.id, b.coverUrl!)),
		findCovers(db, toFind)
	]).then(noop, console.error)

	return { added: plan.creates.length, updated: plan.updates.length, covers }
}

// One book at a time, to go easy on Open Library. A book it doesn't know, or a
// failed search, keeps the initials it shows now.
async function findCovers(db: DB, books: Book[]): Promise<void> {
	for (const book of books) {
		let coverUrl: string | null
		try {
			coverUrl = await findCover(book.title, book.author, sources())
		} catch {
			continue
		}
		if (coverUrl === null) continue
		await updateBook(db, book.id, { coverUrl })
		await cacheCoverImage(db, book.id, coverUrl)
	}
}

function noop() {}

async function clearLibrary(db: DB): Promise<void> {
	for (const book of await getAllBooks(db)) await deleteBook(db, book.id)
}
