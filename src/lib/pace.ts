// How far ahead of or behind an even pace through the year the reader is, in
// books: positive is ahead. `now` is when to measure from.
export function pace(read: number, goal: number, now = new Date()): number {
	const start = new Date(now.getFullYear(), 0, 1).getTime()
	const end = new Date(now.getFullYear() + 1, 0, 1).getTime()
	const expected = (goal * (now.getTime() - start)) / (end - start)
	return Math.round(read - expected)
}

export function paceLabel(read: number, goal: number, now = new Date()): string {
	if (read >= goal) return 'Goal reached'
	const d = pace(read, goal, now)
	if (d === 0) return 'On pace'
	return `${Math.abs(d)} ${Math.abs(d) === 1 ? 'book' : 'books'} ${d > 0 ? 'ahead of' : 'behind'} pace`
}
