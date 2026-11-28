// Unit tests for the library file: parsing, checking and merging, with no app running.
import { describe as group, test, expect } from 'vitest'
import { parseLibrary, planImport, bookKey, libraryFile, importedMessage, FORMAT } from '../../src/lib/library'
import type { Book } from '../../src/lib/types'

const shelf: Book[] = [
	{ id: 'a', title: 'Dune', author: 'Frank Herbert', status: 'planned', progress: 0, dateAdded: '2026-01-01' },
	{ id: 'b', title: 'Piranesi', author: 'Susanna Clarke', status: 'reading', progress: 10, pagesRead: 27, totalPages: 272, dateAdded: '2026-01-02' }
]

group('parseLibrary', () => {
	test('reads a file made by libraryFile', () => {
		const file = libraryFile([{ ...shelf[1], notes: 'Odd and lovely', cover: { contentType: 'image/jpeg', data: 'AAEC' } }])
		expect(file.format).toBe(FORMAT)
		const [book] = parseLibrary(JSON.stringify(file))
		expect(book).toMatchObject({ id: 'b', title: 'Piranesi', pagesRead: 27, totalPages: 272, notes: 'Odd and lovely' })
		expect(book.cover).toEqual({ contentType: 'image/jpeg', data: 'AAEC' })
	})

	test('accepts a bare list of books and fills in defaults', () => {
		const [book] = parseLibrary('[{"title":" Dune ","author":"Frank Herbert"}]')
		expect(book.title).toBe('Dune')
		expect(book.status).toBe('planned')
		expect(book.progress).toBe(0)
		expect(book.dateAdded).toMatch(/^\d{4}-\d{2}-\d{2}$/)
		expect('pagesRead' in book).toBe(false)
	})

	test('works out progress from pages, and a read book is 100%', () => {
		const books = parseLibrary(JSON.stringify({ books: [
			{ title: 'Use of Weapons', author: 'Iain M. Banks', status: 'reading', pagesRead: 91, totalPages: 400 },
			{ title: 'Picard', author: 'Jean-Luc Picard', status: 'read', progress: 3 }
		] }))
		expect(books[0].progress).toBe(23)
		expect(books[1].progress).toBe(100)
	})

	test('drops values that are out of range or malformed', () => {
		const [book] = parseLibrary(JSON.stringify([
			{ title: 'X', author: 'Y', rating: 9, pagesRead: -3, dateRead: 'last week', dateStarted: '2026-10-31T09:00:00Z' }
		]))
		expect(book.rating).toBeUndefined()
		expect(book.pagesRead).toBeUndefined()
		expect(book.dateRead).toBeUndefined()
		expect(book.dateStarted).toBe('2026-10-31')
	})

	test('names the problem in a bad file', () => {
		expect(() => parseLibrary('not json')).toThrow(/not valid JSON/)
		expect(() => parseLibrary('{"shelf":[]}')).toThrow(/no books/)
		expect(() => parseLibrary('[{"author":"Y"}]')).toThrow(/Book 1 has no title/)
		expect(() => parseLibrary('[{"title":"X","author":"Y"},{"title":"Z"}]')).toThrow(/Book 2 \(Z\) has no author/)
		expect(() => parseLibrary('[{"title":"X","author":"Y","status":"abandoned"}]')).toThrow(/unknown status/)
		expect(() => parseLibrary('{"version":99,"books":[]}')).toThrow(/newer Holebooks/)
	})
})

group('planImport', () => {
	test('a new book is created', () => {
		const plan = planImport(shelf, parseLibrary('[{"title":"Empireland","author":"Sathnam Sanghera"}]'))
		expect(plan.creates.map((b) => b.title)).toEqual(['Empireland'])
		expect(plan.updates).toEqual([])
	})

	test('the same title and author updates the book on the shelf and keeps its id', () => {
		const plan = planImport(shelf, parseLibrary('[{"title":"piranesi","author":"SUSANNA  CLARKE","status":"read","rating":5}]'))
		expect(plan.creates).toEqual([])
		expect(plan.updates).toHaveLength(1)
		expect(plan.updates[0]).toMatchObject({ id: 'b', status: 'read', rating: 5, totalPages: 272 })
	})

	test('the same id updates even when the title changed', () => {
		const plan = planImport(shelf, parseLibrary('[{"id":"a","title":"Dune (Deluxe)","author":"Frank Herbert"}]'))
		expect(plan.updates.map((b) => [b.id, b.title])).toEqual([['a', 'Dune (Deluxe)']])
	})

	test('a book twice in the file is imported once, the last copy winning', () => {
		const plan = planImport([], parseLibrary('[{"title":"A","author":"B","notes":"first"},{"title":"a","author":"b","notes":"second"}]'))
		expect(plan.creates).toHaveLength(1)
		expect(plan.creates[0].notes).toBe('second')
	})

	test('two copies of a book with their own ids are both kept, as an export holds them', () => {
		const plan = planImport([], parseLibrary('[{"id":"x","title":"A","author":"B"},{"id":"y","title":"A","author":"B"}]'))
		expect(plan.creates.map((b) => b.id)).toEqual(['x', 'y'])
	})

	test('bookKey ignores case and spacing', () => {
		expect(bookKey({ title: ' Foundation  and Empire', author: 'Isaac Asimov' })).toBe(
			bookKey({ title: 'foundation and empire', author: 'ISAAC ASIMOV ' })
		)
	})
})

group('importedMessage', () => {
	test('counts the books added, and those updated', () => {
		expect(importedMessage(17, 0)).toBe('Imported 17 books')
		expect(importedMessage(1, 0)).toBe('Imported 1 book')
		expect(importedMessage(0, 1)).toBe('Updated 1 book')
		expect(importedMessage(0, 3)).toBe('Updated 3 books')
		expect(importedMessage(2, 1)).toBe('Imported 2 books, updated 1')
	})
})
