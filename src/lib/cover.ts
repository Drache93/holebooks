// What a book without a cover picture shows: a spine colour, picked from its
// id so a book keeps its colour everywhere, and its initials.
export interface SpineColor {
	bg: string
	accent: string
	text: string
}

export const SPINE: SpineColor[] = [
	{ bg: '#1E3A5F', accent: '#2E5A8F', text: '#C8DAEA' },
	{ bg: '#2D4A2A', accent: '#4A7A44', text: '#C4DCC0' },
	{ bg: '#4A2040', accent: '#7A3A65', text: '#E4C4D8' },
	{ bg: '#3A2A10', accent: '#6A5020', text: '#DCCCA0' },
	{ bg: '#1A3A4A', accent: '#2A6A7A', text: '#B8D8E4' },
	{ bg: '#3A1A1A', accent: '#7A3030', text: '#E4C4C4' },
	{ bg: '#2A3040', accent: '#4A5570', text: '#C4CCE0' },
	{ bg: '#1A3A30', accent: '#2A6A58', text: '#B8E0D8' }
]

export function bookColor(id: string): SpineColor {
	let h = 0
	for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) & 0xffff
	return SPINE[h % SPINE.length]
}

// The first letters of the first two words longer than two letters.
export function initials(title: string): string {
	return title
		.split(' ')
		.filter((w) => w.length > 2)
		.slice(0, 2)
		.map((w) => w[0].toUpperCase())
		.join('')
}
