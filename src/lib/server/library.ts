import type { DB } from './app.ts'
import type { Book } from '../types.ts'
import {
	getAllBooks,
	getBook,
	getCoverImage,
	cacheCoverImage,
	putBook,
	putCover,
	updateBook,
	deleteBook,
	hasCover,
	dropBlankCover
} from './books.ts'
import { findCovers as searchCovers, sources } from './openlibrary.ts'
import b4a from 'b4a'
import { libraryFile, planImport, type ExportedBook, type LibraryFile } from '../library.ts'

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

export interface CoverSearch {
	// Books given a cover.
	found: number
	// Books Open Library has no cover for, by id.
	missing: string[]
	// Books whose search failed, as when offline: tried again next time.
	failed: number
}

export interface CoverSearchOptions {
	// Books to leave out, such as those Open Library had nothing for lately.
	skip?: Set<string>
	// Milliseconds between searches, to go easy on Open Library.
	pause?: number
	// Checked before each search: true stops, as when the app is closing.
	stopped?: () => boolean
}

// Look up a cover for every book with none at all: no photo, no picture saved
// and no link to one. A book with a photo is never touched.
export async function findMissingCovers(
	db: DB,
	opts: CoverSearchOptions = {}
): Promise<CoverSearch> {
	const books: Book[] = []
	for (const book of await getAllBooks(db)) {
		if (opts.skip?.has(book.id)) continue
		if (await dropBlankCover(db, book)) book.coverUrl = undefined
		if (book.coverUrl) continue
		if (!(await hasCover(db, book.id))) books.push(book)
	}
	return findCovers(db, books, opts)
}

// Look up a cover for one book with no link to one, true if one was kept.
export async function findCover(db: DB, book: Book): Promise<boolean> {
	return (await findCovers(db, [book])).found > 0
}

// One book at a time, to go easy on Open Library. A book it doesn't know, or a
// failed search, keeps the initials it shows now.
async function findCovers(
	db: DB,
	books: Book[],
	{ pause = 0, stopped = () => false }: CoverSearchOptions = {}
): Promise<CoverSearch> {
	const result: CoverSearch = { found: 0, missing: [], failed: 0 }
	for (const [i, book] of books.entries()) {
		if (stopped()) break
		if (i > 0 && pause > 0) await new Promise((resolve) => setTimeout(resolve, pause))
		let urls: string[]
		try {
			urls = await searchCovers(book.title, book.author, sources())
		} catch {
			result.failed++
			continue
		}
		// The first that gives a picture, which is kept before the book links to
		// it, so a link never points at nothing.
		let kept: string | null = null
		for (const url of urls.slice(0, 3)) {
			if (await cacheCoverImage(db, book.id, url)) {
				kept = url
				break
			}
		}
		if (kept === null) {
			result.missing.push(book.id)
			continue
		}
		await updateBook(db, book.id, { coverUrl: kept })
		result.found++
	}
	return result
}

function noop() {}

async function clearLibrary(db: DB): Promise<void> {
	for (const book of await getAllBooks(db)) await deleteBook(db, book.id)
}
