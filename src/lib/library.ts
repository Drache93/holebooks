// The library file: a plain JSON copy of every book, made by Export and read by Import.
// It knows nothing about the database, so it survives a change of storage.

import type { Book, BookStatus } from './types.ts'

export const FORMAT = 'holebooks-library'
export const VERSION = 1

export interface ExportedCover {
	contentType: string
	data: string // base64
}

export interface ExportedBook extends Book {
	cover?: ExportedCover
}

export interface LibraryFile {
	format: typeof FORMAT
	version: number
	exportedAt: string
	books: ExportedBook[]
}

export interface ImportPlan {
	creates: ExportedBook[]
	updates: ExportedBook[] // carry the id of the book they replace
}

const STATUSES: BookStatus[] = ['reading', 'read', 'planned']
const DATE = /^\d{4}-\d{2}-\d{2}$/

export function libraryFile(books: ExportedBook[], now = new Date()): LibraryFile {
	return { format: FORMAT, version: VERSION, exportedAt: now.toISOString(), books }
}

export function libraryFileName(now = new Date()): string {
	return `holebooks-${now.toISOString().slice(0, 10)}.json`
}

// Reads a library file, or a bare array of books. Throws an Error that names the problem.
export function parseLibrary(text: string): ExportedBook[] {
	let data: unknown
	try {
		data = JSON.parse(text)
	} catch {
		throw new Error('This is not a library file: it is not valid JSON')
	}
	const list = Array.isArray(data) ? data : (data as { books?: unknown } | null)?.books
	if (!Array.isArray(list)) throw new Error('This is not a library file: it has no books')
	const version = Array.isArray(data) ? VERSION : (data as { version?: unknown }).version
	if (typeof version === 'number' && version > VERSION) {
		throw new Error('This file comes from a newer Holebooks; update the app first')
	}
	return list.map((raw, i) => toBook(raw, i))
}

function toBook(raw: unknown, index: number): ExportedBook {
	const where = `Book ${index + 1}`
	if (!raw || typeof raw !== 'object') throw new Error(`${where} is not a book`)
	const r = raw as Record<string, unknown>

	const title = text(r.title)
	const author = text(r.author)
	if (!title) throw new Error(`${where} has no title`)
	if (!author) throw new Error(`${where} (${title}) has no author`)

	const status = (text(r.status) ?? 'planned') as BookStatus
	if (!STATUSES.includes(status)) {
		throw new Error(`${where} (${title}) has an unknown status "${status}"`)
	}

	const totalPages = count(r.totalPages)
	const pagesRead = count(r.pagesRead)
	const rating = count(r.rating)

	const book: ExportedBook = {
		id: text(r.id) ?? '',
		title,
		author,
		status,
		progress: progressOf(status, count(r.progress), pagesRead, totalPages),
		pagesRead,
		totalPages,
		dateAdded: date(r.dateAdded) ?? today(),
		dateStarted: date(r.dateStarted),
		dateRead: date(r.dateRead),
		genre: text(r.genre),
		rating: rating && rating >= 1 && rating <= 5 ? rating : undefined,
		notes: text(r.notes),
		isbn: text(r.isbn),
		coverUrl: text(r.coverUrl),
		coverVersion: count(r.coverVersion)
	}

	const cover = r.cover as Record<string, unknown> | undefined
	if (cover && text(cover.contentType) && text(cover.data)) {
		book.cover = { contentType: text(cover.contentType)!, data: text(cover.data)! }
	}

	return withoutUndefined(book)
}

function progressOf(
	status: BookStatus,
	progress: number | undefined,
	pagesRead: number | undefined,
	totalPages: number | undefined
): number {
	if (status === 'read') return 100
	if (progress !== undefined) return Math.min(100, progress)
	if (pagesRead !== undefined && totalPages) {
		return Math.min(100, Math.round((pagesRead / totalPages) * 100))
	}
	return 0
}

// Two books are the same if they have the same id, or the same title and author.
export function bookKey(book: Pick<Book, 'title' | 'author'>): string {
	const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
	return `${norm(book.title)}\u0000${norm(book.author)}`
}

// Works out which incoming books are new and which replace a book already on the shelf.
// A matched book keeps its id; the file's values win for every field the file sets.
export function planImport(existing: Book[], incoming: ExportedBook[]): ImportPlan {
	const byId = new Map(existing.map((b) => [b.id, b]))
	const byKey = new Map(existing.map((b) => [bookKey(b), b]))

	// The last copy of a book in the file wins. Books with their own ids are
	// told apart by id, so an export with two copies of a title restores both.
	const unique = new Map<string, ExportedBook>()
	for (const book of incoming) {
		const key = book.id ? `id\u0000${book.id}` : bookKey(book)
		unique.delete(key)
		unique.set(key, book)
	}

	const plan: ImportPlan = { creates: [], updates: [] }
	for (const book of unique.values()) {
		const match = (book.id && byId.get(book.id)) || byKey.get(bookKey(book))
		if (match) plan.updates.push({ ...match, ...book, id: match.id })
		else plan.creates.push(book)
	}
	return plan
}

function text(v: unknown): string | undefined {
	if (typeof v !== 'string') return undefined
	const t = v.trim()
	return t || undefined
}

function count(v: unknown): number | undefined {
	const n = typeof v === 'string' && v.trim() ? Number(v) : v
	return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n) : undefined
}

function date(v: unknown): string | undefined {
	const t = text(v)?.slice(0, 10)
	return t && DATE.test(t) ? t : undefined
}

function today(): string {
	return new Date().toISOString().slice(0, 10)
}

function withoutUndefined<T extends object>(o: T): T {
	return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T
}

// What the shelf says after an import: how many books came in, and how many
// already there were updated.
export function importedMessage(added: number, updated: number): string {
	const books = (n: number) => `${n} ${n === 1 ? 'book' : 'books'}`
	if (added === 0 && updated > 0) return `Updated ${books(updated)}`
	if (updated === 0) return `Imported ${books(added)}`
	return `Imported ${books(added)}, updated ${updated}`
}

// What the library screen says after looking for missing covers.
export function coversMessage({ found, missing, failed }: { found: number; missing: number; failed: number }): string {
	const books = (n: number) => `${n} ${n === 1 ? 'book' : 'books'}`
	const parts: string[] = []
	if (found > 0) parts.push(`Found ${found} ${found === 1 ? 'cover' : 'covers'}.`)
	if (missing > 0) parts.push(`Open Library has none for ${books(missing)}.`)
	if (failed > 0) parts.push(`Couldn’t reach Open Library for ${books(failed)}; try again later.`)
	return parts.length > 0 ? parts.join(' ') : 'Every book already has a cover.'
}
