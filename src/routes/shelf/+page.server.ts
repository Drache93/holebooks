import type { PageServerLoad } from './$types'
import { getAllBooks, computeYearStats } from '$lib/server/books'
import { importedMessage } from '$lib/library'

export const load: PageServerLoad = async ({ locals, url }) => {
	await locals.app?.ready()
	const books = await getAllBooks(locals.app!.db!)

	const currentYear = new Date().getFullYear()
	const yearParam = Number(url.searchParams.get('year')) || currentYear
	const stats = computeYearStats(books, yearParam)

	// Years that have at least one read book, plus current year
	const yearsWithReads = [
		...new Set(
			books
				.filter((b) => b.status === 'read' && b.dateRead)
				.map((b) => Number(b.dateRead!.slice(0, 4)))
				.filter(Boolean)
		)
	].sort()
	if (!yearsWithReads.includes(currentYear)) yearsWithReads.push(currentYear)

	const readThisYear = books.filter(
		(b) => b.status === 'read' && b.dateRead?.startsWith(String(yearParam))
	)

	return {
		reading: books.filter((b) => b.status === 'reading'),
		read: readThisYear,
		planned: books.filter((b) => b.status === 'planned'),
		// Every finished book, newest first, for the Read filter.
		allRead: books
			.filter((b) => b.status === 'read')
			.sort((a, b) => (b.dateRead ?? '').localeCompare(a.dateRead ?? '')),
		stats,
		year: yearParam,
		years: yearsWithReads,
		// Set when an import has just brought the user here.
		toast: url.searchParams.has('added')
			? importedMessage(count(url, 'added'), count(url, 'updated'))
			: null,
		// Covers are being looked up: the page reloads its data until they're in.
		findingCovers: locals.app!.findingCovers
	}
}

function count(url: URL, name: string): number {
	return Math.max(0, Math.floor(Number(url.searchParams.get(name)) || 0))
}
