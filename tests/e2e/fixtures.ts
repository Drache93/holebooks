import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test'

export { expect }

export interface NewBook {
	title: string
	author?: string
	status?: 'planned' | 'reading' | 'read'
	totalPages?: number
	genre?: string
	coverUrl?: string
}

// The fake Open Library from playwright.config.ts.
export const FAKE_COVERS = 'http://localhost:5199'

// Every test gets a page that can only reach the app and the fake Open
// Library. Anything else (Google Fonts, the real covers.openlibrary.org) is
// refused and noted in `outside`, so a test can say what left the device.
//
// goto and reload also wait for the page to settle, so it has hydrated before
// a test types or clicks: the dev server loads modules one by one, and input
// typed before hydration is lost (see the report's "typing too early").
export const test = base.extend<{ outside: string[] }>({
	page: async ({ page }, use) => {
		const goto = page.goto.bind(page)
		const reload = page.reload.bind(page)
		page.goto = async (url, opts) => {
			const res = await goto(url, opts)
			await page.waitForLoadState('networkidle')
			return res
		}
		page.reload = async (opts) => {
			const res = await reload(opts)
			await page.waitForLoadState('networkidle')
			return res
		}
		await use(page)
	},
	outside: [
		async ({ context }, use) => {
			const outside: string[] = []
			await context.route(/^https?:\/\/(?!localhost[:/])/, (route) => {
				outside.push(new URL(route.request().url()).host)
				return route.abort('blockedbyclient')
			})
			await use(outside)
		},
		{ auto: true }
	]
})

// Adds a book through the add form's action, the way a browser without
// JavaScript would, and returns its id. Each test that changes a book makes
// its own, so tests don't depend on each other's leftovers.
export async function addBook(request: APIRequestContext, book: NewBook): Promise<string> {
	const res = await request.post('/add', {
		multipart: {
			title: book.title,
			author: book.author ?? 'Test Author',
			status: book.status ?? 'reading',
			totalPages: String(book.totalPages ?? 300),
			genre: book.genre ?? '',
			coverUrl: book.coverUrl ?? '',
			isbn: ''
		},
		headers: { accept: 'text/html' },
		maxRedirects: 0
	})
	// The form comes back, with a note whose Open link names the new book.
	const html = await res.text()
	expect(res.status(), html).toBe(200)
	const id = html.match(/href="\/book\/([\w-]+)"/)?.[1]
	expect(id, html).toBeTruthy()
	return id!
}

export async function openBook(page: Page, book: NewBook): Promise<string> {
	const id = await addBook(page.request, book)
	await page.goto(`/book/${id}`)
	return id
}

// A unique title, so a test finds its own book on a shared shelf.
export function title(name: string): string {
	return `${name} ${Math.random().toString(36).slice(2, 7)}`
}
