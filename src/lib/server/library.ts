import type { DB } from '$lib/server/app'
import type { Book } from '$lib/types'
import { getAllBooks, getCoverImage, cacheCoverImage } from '$lib/server/books'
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
		await db.insert('@holebooks/books', row)
		if (cover) {
			await db.insert('@holebooks/covers', {
				id: row.id,
				data: Buffer.from(cover.data, 'base64'),
				contentType: cover.contentType
			})
		} else if (row.coverUrl && !(await db.get('@holebooks/covers', { id: row.id }))) {
			toFetch.push(row)
		}
	}
	await db.flush()

	// Covers named by URL are fetched after the import returns, as adding a book does.
	Promise.all(toFetch.map((b) => cacheCoverImage(db, b.id, b.coverUrl!))).catch(console.error)

	return { added: plan.creates.length, updated: plan.updates.length }
}

async function clearLibrary(db: DB): Promise<void> {
	for (const book of await getAllBooks(db)) {
		await db.delete('@holebooks/books', { id: book.id })
		await db.delete('@holebooks/covers', { id: book.id })
	}
	await db.flush()
}
