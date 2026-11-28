import type { Page } from '@playwright/test'

// Every screen the accessibility and layout checks visit, after the web
// playbook's screens.ts. The sample books have fixed ids: 1 is being read,
// 3 is read with notes, 6 is planned. A new screen goes here once and both
// checks cover it.
export interface Screen {
	name: string
	path: string
	// Gets the screen into the state to check, after the page has loaded.
	open?: (page: Page) => Promise<void>
}

export const SCREENS: Screen[] = [
	{ name: 'reading', path: '/' },
	{ name: 'reading, finishing a book', path: '/', open: (p) => p.locator('.card button:visible', { hasText: 'Finished' }).first().click() },
	{
		name: 'reading, adding a book',
		path: '/',
		open: async (p) => {
			await p.locator('a:visible', { hasText: /^\+/ }).first().click()
			await p.getByLabel('Search by title, author or ISBN').fill('dune')
			await p.getByText('Frank Herbert · 604 pages').waitFor()
		}
	},
	{ name: 'shelf', path: '/shelf' },
	{ name: 'year', path: '/year' },
	{ name: 'settings', path: '/settings' },
	{ name: 'shelf, searched with no match', path: '/shelf', open: (p) => p.getByPlaceholder('Search your shelf…').fill('xyznotabook') },
	{ name: 'add a book', path: '/add' },
	{
		name: 'add a book, search results',
		path: '/add',
		open: async (p) => {
			await p.getByPlaceholder('Search by title, author, or ISBN…').fill('dune')
			await p.locator('.result-btn').first().waitFor()
		}
	},
	{
		name: 'add a book, no search results',
		path: '/add',
		open: async (p) => {
			await p.getByPlaceholder('Search by title, author, or ISBN…').fill('zzzz no such book')
			await p.getByRole('status').waitFor()
		}
	},
	{ name: 'add a book, already read', path: '/add', open: (p) => p.getByText('Already Read').click() },
	{
		name: 'add a book, just added',
		path: '/add',
		open: async (p) => {
			await p.getByLabel('Title *').fill('A Very Long Title That Will Not Fit In The Note At Phone Width')
			await p.getByLabel('Author *').fill('Ann Author')
			await p.getByRole('button', { name: 'Add to shelf' }).click()
			await p.locator('.toast .initials').waitFor()
		}
	},
	{ name: 'book being read', path: '/book/1' },
	{
		name: 'book being read, every panel open',
		path: '/book/1',
		open: async (p) => {
			await p.getByRole('button', { name: 'Manually edit' }).click()
			await p.getByRole('button', { name: 'Set a different date' }).click()
			await p.locator('.expand-toggle').click()
			await p.getByRole('button', { name: 'Remove from shelf' }).click()
		}
	},
	{ name: 'finished book', path: '/book/3' },
	{ name: 'planned book', path: '/book/6' },
	{ name: 'book not found', path: '/book/no-such-book' },
	{ name: 'devices', path: '/devices' }
]

export const THEMES = ['light', 'dark'] as const

export const WIDTHS = [320, 360, 390, 430, 1280]
