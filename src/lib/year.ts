import type { Book } from './types'

// The books finished in a year, by month: twelve counts, January first.
export function byMonth(read: Book[]): number[] {
	const months = new Array(12).fill(0)
	for (const b of read) {
		const m = Number(b.dateRead?.slice(5, 7))
		if (m >= 1 && m <= 12) months[m - 1]++
	}
	return months
}

// The mean of the stars given, to one place, or null when none were.
export function averageRating(read: Book[]): number | null {
	const rated = read.filter((b) => b.rating)
	if (!rated.length) return null
	return Math.round((rated.reduce((s, b) => s + b.rating!, 0) / rated.length) * 10) / 10
}
