import b4a from 'b4a'
import type { Book, YearStats } from '../types.ts'
import type { Entry } from 'beedrive'
import type { DB } from './app.ts'
import { outboundFetch } from './fetch.ts'

// The library is a beedrive of files, so it can be mirrored to a folder as is:
//
//   /books/<id>.json   one book, an inline JSON file
//   /covers/<id>       its cover image, content type in the entry's metadata
//
// A book is written whole only when it's created. Every change after that is
// a patch of the fields it sets, which beedrive applies in its own order, so
// two devices changing different fields of one book both keep their change.
// A whole-file put over a book another device changed would leave a
// conflicted copy instead.

// A change to a book: a value sets the field, null clears it, and undefined
// (or a field left out) leaves it alone.
export type BookPatch = { [K in keyof Book]?: Book[K] | null }

// How long to wait for a cover's bytes from another device.
const COVER_WAIT = 3000

const bookPath = (id: string) => `/books/${id}.json`
const coverPath = (id: string) => `/covers/${id}`

// Fetch a cover and keep it, true if one was kept. Best effort: a failed
// fetch, or Open Library's blank stand-in, keeps nothing.
export async function cacheCoverImage(db: DB, bookId: string, coverUrl: string): Promise<boolean> {
	try {
		const res = await outboundFetch(coverUrl, { headers: { 'User-Agent': 'Holebooks/1.0' } })
		if (!res.ok) return false
		const contentType = res.headers.get('content-type') ?? 'image/jpeg'
		const data = b4a.from(await res.arrayBuffer())
		if (isBlank(data.byteLength, contentType)) return false
		await putCover(db, bookId, data, contentType)
		return true
	} catch {
		return false
	}
}

// Open Library's answer for a cover it doesn't have, unless asked not to: a
// 1x1 GIF of 43 bytes. No real cover is that small.
export function isBlank(size: number, contentType: string): boolean {
	return contentType === 'image/gif' && size < 100
}

// A cover kept before the check above: Open Library's blank, saved as if it
// were a cover. Removed, with the link that gave it, so the book is looked up
// again. Never a photo, which a book notes with coverVersion.
export async function dropBlankCover(db: DB, book: Book): Promise<boolean> {
	if (book.coverVersion) return false
	const entry = (await db.entry(coverPath(book.id))) as {
		value: { blob?: { byteLength: number }; metadata?: { contentType?: string } }
	} | null
	if (!entry) return false
	const size = entry.value.blob?.byteLength ?? Infinity
	if (!isBlank(size, entry.value.metadata?.contentType ?? '')) return false
	await db.del(coverPath(book.id))
	await updateBook(db, book.id, { coverUrl: null })
	return true
}

export async function putCover(
	db: DB,
	bookId: string,
	data: Uint8Array,
	contentType = 'image/jpeg'
): Promise<void> {
	await db.put(coverPath(bookId), data, { metadata: { contentType } })
}

// A cover photo chosen for a book, replacing any it had. The book notes when,
// which changes the cover's address, so pages show the new one at once
// rather than the old one they cached. Null if there's no such book.
export async function setCover(
	db: DB,
	bookId: string,
	data: Uint8Array,
	contentType: string
): Promise<Book | null> {
	if (!(await db.exists(bookPath(bookId)))) return null
	await putCover(db, bookId, data, contentType)
	return updateBook(db, bookId, { coverVersion: Date.now() })
}

// Null when there's no cover, or its bytes are on a device that isn't
// reachable yet.
export async function getCoverImage(
	db: DB,
	bookId: string
): Promise<{ data: Buffer; contentType: string } | null> {
	const entry = await db.entry(coverPath(bookId))
	if (!entry) return null
	let data: Uint8Array | null
	try {
		data = await db.get(entry as never, { timeout: COVER_WAIT } as never)
	} catch {
		return null
	}
	if (!data) return null
	return { data: b4a.from(data) as Buffer, contentType: entry.value.metadata?.contentType ?? 'image/jpeg' }
}

const SEED_BOOKS: Book[] = [
	{
		id: '1',
		title: 'The Remains of the Day',
		author: 'Kazuo Ishiguro',
		status: 'reading',
		progress: 65,
		pagesRead: 195,
		totalPages: 258,
		dateAdded: '2026-01-10',
		genre: 'Literary Fiction'
	},
	{
		id: '2',
		title: 'Piranesi',
		author: 'Susanna Clarke',
		status: 'reading',
		progress: 30,
		pagesRead: 60,
		totalPages: 272,
		dateAdded: '2026-02-14',
		genre: 'Fantasy'
	},
	{
		id: '3',
		title: 'The Master and Margarita',
		author: 'Mikhail Bulgakov',
		status: 'read',
		progress: 100,
		pagesRead: 412,
		totalPages: 412,
		dateAdded: '2026-01-01',
		dateRead: '2026-01-28',
		genre: 'Satire',
		rating: 5,
		notes: 'Utterly original. The Moscow sequences are absurdist gold.'
	},
	{
		id: '4',
		title: 'Educated',
		author: 'Tara Westover',
		status: 'read',
		progress: 100,
		pagesRead: 334,
		totalPages: 334,
		dateAdded: '2025-12-15',
		dateRead: '2026-02-03',
		genre: 'Memoir',
		rating: 4
	},
	{
		id: '5',
		title: 'The Name of the Rose',
		author: 'Umberto Eco',
		status: 'read',
		progress: 100,
		pagesRead: 502,
		totalPages: 502,
		dateAdded: '2025-11-20',
		dateRead: '2026-03-12',
		genre: 'Historical Mystery',
		rating: 4,
		notes: 'Dense but rewarding. The monastery setting is incredible.'
	},
	{
		id: '6',
		title: 'The Wind-Up Bird Chronicle',
		author: 'Haruki Murakami',
		status: 'planned',
		progress: 0,
		totalPages: 607,
		dateAdded: '2026-01-05',
		genre: 'Literary Fiction'
	},
	{
		id: '7',
		title: 'Dune',
		author: 'Frank Herbert',
		status: 'planned',
		progress: 0,
		totalPages: 688,
		dateAdded: '2026-03-01',
		genre: 'Science Fiction'
	},
	{
		id: '8',
		title: 'Never Let Me Go',
		author: 'Kazuo Ishiguro',
		status: 'planned',
		progress: 0,
		totalPages: 288,
		dateAdded: '2026-02-20',
		genre: 'Dystopian'
	},
	{
		id: '9',
		title: 'A Gentleman in Moscow',
		author: 'Amor Towles',
		status: 'planned',
		progress: 0,
		totalPages: 462,
		dateAdded: '2026-04-02',
		genre: 'Historical Fiction'
	}
]

function toBook(raw: Record<string, unknown>): Book {
	return raw as unknown as Book
}

function parse(data: Uint8Array): Book {
	return toBook(JSON.parse(b4a.toString(data)))
}

// Only the fields that are set, so a file holds what the book has.
function fields(book: Book | BookPatch): Record<string, unknown> {
	return Object.fromEntries(Object.entries(book).filter(([, v]) => v !== undefined && v !== null))
}

// Whether the book has a picture saved: a photo, or a cover fetched before.
export function hasCover(db: DB, bookId: string): Promise<boolean> {
	return db.exists(coverPath(bookId))
}

export async function migrateCoverImages(db: DB): Promise<void> {
	for (const book of await getAllBooks(db)) {
		if (!book.coverUrl) continue
		if (await db.exists(coverPath(book.id))) continue
		await cacheCoverImage(db, book.id, book.coverUrl)
	}
}

export async function seedIfEmpty(db: DB): Promise<void> {
	if ((await getAllBooks(db)).length > 0) return
	const batch = db.batch()
	for (const book of SEED_BOOKS) await batch.put(bookPath(book.id), json(book), { inline: 'json' })
	await batch.flush()
}

function json(book: Book): Uint8Array {
	return b4a.from(JSON.stringify(fields(book)))
}

export async function getAllBooks(db: DB): Promise<Book[]> {
	const books: Book[] = []
	for await (const entry of db.list('/books', { recursive: false }) as AsyncIterable<Entry>) {
		if (!entry.key.endsWith('.json') || !entry.value.inline) continue
		books.push(parse(entry.value.inline.data))
	}
	return books
}

export async function getBook(db: DB, id: string): Promise<Book | null> {
	const data = await db.get(bookPath(id))
	return data ? parse(data) : null
}

// Write a book whole: for a new book, or one copied in from elsewhere.
export async function putBook(db: DB, book: Book): Promise<void> {
	await db.put(bookPath(book.id), json(book), { inline: 'json' })
}

// A new book, with its cover kept unless `cover` is false, as when the add
// form fetches it afterwards so adding doesn't wait on Open Library.
export async function createBook(
	db: DB,
	data: Omit<Book, 'id' | 'dateAdded'>,
	{ cover = true }: { cover?: boolean } = {}
): Promise<Book> {
	const id = crypto.randomUUID()
	const book: Book = { ...data, id, dateAdded: new Date().toISOString().slice(0, 10) }
	await putBook(db, book)
	if (cover && book.coverUrl) await cacheCoverImage(db, id, book.coverUrl)
	return (await getBook(db, id))!
}

export async function updateBook(db: DB, id: string, patch: BookPatch): Promise<Book | null> {
	if (!(await db.exists(bookPath(id)))) return null
	const edits = Object.entries(patch)
		.filter(([k, v]) => v !== undefined && k !== 'id')
		.map(([k, v]) => ({ path: '/' + k, set: v as unknown }))
	if (edits.length > 0) await db.patch(bookPath(id), edits as never)
	return getBook(db, id)
}

export async function deleteBook(db: DB, id: string): Promise<boolean> {
	if (!(await db.exists(bookPath(id)))) return false
	await db.del(bookPath(id))
	if (await db.exists(coverPath(id))) await db.del(coverPath(id))
	return true
}

export function computeYearStats(
	books: Book[],
	year = new Date().getFullYear(),
	goal = 20
): YearStats {
	const readThisYear = books.filter(
		(b) => b.status === 'read' && b.dateRead?.startsWith(String(year))
	)
	return {
		year,
		read: readThisYear.length,
		reading: books.filter((b) => b.status === 'reading').length,
		planned: books.filter((b) => b.status === 'planned').length,
		pagesRead: readThisYear.reduce((sum, b) => sum + (b.pagesRead ?? b.totalPages ?? 0), 0),
		goal
	}
}
