// Flow tests for backing up and restoring the library through the app.
import type { Page } from '@playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test, expect } from './fixtures.ts'

const run = Date.now().toString(36)

async function importText(page: Page, text: string, opts: { replace?: boolean } = {}) {
	await page.goto('/library')
	await page.waitForLoadState('networkidle')
	await page.locator('.import-text').fill(text)
	if (opts.replace) await page.locator('.replace-box').check()
	await page.locator('.import-btn').click()
}

// A successful import ends on the shelf, which says what came in.
async function expectImported(page: Page, message: string | RegExp) {
	await expect(page).toHaveURL(/\/shelf\?added=\d+&updated=\d+$/)
	await expect(page.locator('.toast')).toContainText(message)
}

test.describe('Library — export', () => {
	test('settings link to backing up and restoring', async ({ page }) => {
		await page.goto('/settings')
		await page.getByRole('link', { name: 'Download', exact: true }).click()
		await expect(page).toHaveURL('/library#export-h')
		await expect(page.getByRole('heading', { name: 'Keep a copy in a folder' })).toBeVisible()
		await expect(page.getByRole('heading', { name: 'Download a backup' })).toBeVisible()
		await expect(page.getByRole('heading', { name: 'Import from file' })).toBeVisible()
	})

	test('the file holds every book on the shelf', async ({ page, request }) => {
		const res = await request.get('/api/library')
		expect(res.headers()['content-disposition']).toMatch(/attachment; filename="holebooks-\d{4}-\d{2}-\d{2}\.json"/)
		const file = await res.json()
		expect(file.format).toBe('holebooks-library')
		expect(file.version).toBe(1)

		await page.goto('/shelf')
		const onShelf = await page.locator('.grid .tile .ttl').allTextContents()
		const titles = file.books.map((b: { title: string }) => b.title)
		for (const t of onShelf) expect(titles).toContain(t.trim())
	})

	test('Download backup packs a zip, shows how far it got, and downloads it', async ({ page }) => {
		await page.goto('/library')
		await page.waitForLoadState('networkidle')
		const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.export-btn').click()])
		expect(download.suggestedFilename()).toMatch(/^holebooks-.*\.zip$/)
		await expect(page.locator('.zip-msg')).toContainText(/Made holebooks-.*\.zip/)
	})

	test('a downloaded backup zip imports back', async ({ page }) => {
		await page.goto('/library')
		await page.waitForLoadState('networkidle')
		const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.export-btn').click()])
		const zip = fs.readFileSync(await download.path())
		await page.locator('.file-input').setInputFiles({ name: download.suggestedFilename(), mimeType: 'application/zip', buffer: zip })
		await expect(page.locator('.picker-name')).toHaveText(/\.zip$/)
		await page.locator('.import-btn').click()
		await expectImported(page, /Updated \d+ books/)
	})

	test('Copy as text shows the file to copy by hand', async ({ page }) => {
		await page.goto('/library')
		await page.locator('.copy-btn').click()
		await expect(page.locator('.export-text')).toHaveValue(/"format": "holebooks-library"/)
	})
})

test.describe('Library — import', () => {
	const title = `Use of Weapons ${run}`
	const file = JSON.stringify({
		format: 'holebooks-library',
		version: 1,
		books: [
			{ title, author: 'Iain M. Banks', status: 'reading', pagesRead: 91, totalPages: 400, dateStarted: '2026-11-01', genre: 'Science Fiction' }
		]
	})

	test('pasting a file adds its books to the shelf', async ({ page }) => {
		await importText(page, file)
		await expectImported(page, 'Imported 1 book')
		await expect(page.locator('.grid .tile').filter({ hasText: title })).toBeVisible()
		await page.goto('/')
		const card = page.locator('.card').filter({ hasText: title })
		await expect(card.locator('.big')).toHaveText('91')
	})

	test('importing the same book again updates it rather than adding it twice', async ({ page }) => {
		const again = file.replace('"pagesRead":91', '"pagesRead":120')
		await importText(page, again)
		await expectImported(page, 'Updated 1 book')
		await expect(page.locator('.grid .tile').filter({ hasText: title })).toHaveCount(1)
		await page.goto('/')
		const card = page.locator('.card').filter({ hasText: title })
		await expect(card.locator('.big')).toHaveText('120')
	})

	test('a finished book keeps its rating, dates and notes', async ({ page }) => {
		const t = `The Autobiography of Jean-Luc Picard ${run}`
		await importText(page, JSON.stringify([
			{ title: t, author: 'Jean-Luc Picard', status: 'read', rating: 5, totalPages: 280, dateStarted: '2026-10-31', dateRead: '2026-10-31', notes: 'Brings together all the stories really nicely' }
		]))
		await expectImported(page, 'Imported 1 book')
		await page.goto('/shelf')
		await page.locator('.grid .tile').filter({ hasText: t }).click()
		await expect(page.locator('.status-pill')).toHaveText(/finished/i)
		await expect(page.getByText('Finished 2026-10-31')).toBeVisible()
		await expect(page.locator('textarea[name="notes"]')).toHaveValue('Brings together all the stories really nicely')
	})

	test('choosing a file imports it', async ({ page }) => {
		const t = `Empireland ${run}`
		await page.goto('/library')
		await page.waitForLoadState('networkidle')
		await expect(page.locator('.picker-name')).toHaveText('No file chosen')
		await page.locator('.file-input').setInputFiles({
			name: 'library.json',
			mimeType: 'application/json',
			buffer: Buffer.from(JSON.stringify([{ title: t, author: 'Sathnam Sanghera' }]))
		})
		await expect(page.locator('.picker-name')).toHaveText('library.json')
		await page.locator('.import-btn').click()
		await expectImported(page, 'Imported 1 book')
		await expect(page.locator('.grid .tile').filter({ hasText: t })).toBeVisible()
	})

	test('a bad file says what is wrong and changes nothing', async ({ page, request }) => {
		const before = (await (await request.get('/api/library')).json()).books.length
		await importText(page, '[{"title":"No author here"}]')
		await expect(page.locator('.msg.error')).toContainText('has no author')
		await page.locator('.import-text').fill('')
		await page.locator('.import-btn').click()
		await expect(page.locator('.msg.error')).toContainText('Choose a library file')
		const after = (await (await request.get('/api/library')).json()).books.length
		expect(after).toBe(before)
	})

	test('replace swaps the shelf for the file, and restoring an export brings it all back', async ({ page, request }) => {
		const backup = await (await request.get('/api/library')).text()
		const count = JSON.parse(backup).books.length
		const t = `Only Book ${run}`

		await importText(page, JSON.stringify([{ title: t, author: 'Nobody', status: 'reading', pagesRead: 1, totalPages: 10 }]), { replace: true })
		await expectImported(page, 'Imported 1 book')
		await expect(page.locator('.grid .tile')).toHaveCount(1)
		await expect(page.locator('.grid .tile .ttl')).toHaveText(t)

		await importText(page, backup, { replace: true })
		await expectImported(page, `Imported ${count} books`)
		const restored = await (await request.get('/api/library')).json()
		// A book the backup has no cover for may have gained one from Open
		// Library since; everything else comes back as it was.
		type Saved = { cover?: unknown; coverUrl?: string }
		const before: Saved[] = JSON.parse(backup).books
		const asSaved = (b: Saved, i: number) => (before[i].cover ? b : { ...b, cover: undefined, coverUrl: before[i].coverUrl })
		expect(restored.books.map(asSaved)).toEqual(before)
	})

	test('the toast goes when dismissed, and a reload doesn’t bring it back', async ({ page }) => {
		await importText(page, JSON.stringify([{ title: `Toast ${run}`, author: 'Nobody' }]))
		await expectImported(page, 'Imported 1 book')
		await page.getByRole('button', { name: 'Dismiss' }).click()
		await expect(page.locator('.toast')).toHaveCount(0)
		await expect(page).toHaveURL(/\/shelf$/)
		await page.reload()
		await expect(page.locator('.toast')).toHaveCount(0)
	})

	test('a book with no cover gets one from Open Library', async ({ page, request }) => {
		const t = `Dune ${run}`
		await importText(page, JSON.stringify([{ title: t, author: 'Frank Herbert' }]))
		await expectImported(page, 'Imported 1 book')
		// The shelf shows it as it arrives, without a reload.
		await expect(page.locator('.grid .tile').filter({ hasText: t }).locator('img')).toBeVisible({ timeout: 10_000 })
		const file = await (await request.get('/api/library')).json()
		expect(file.books.find((b: { title: string }) => b.title === t)?.coverUrl).toMatch(/\/b\/id\/42-M\.jpg$/)
	})
})

test.describe('Library — covers', () => {
	test('a book added by hand is given its cover as it is added, and Find missing covers still runs', async ({ page, request }) => {
		const t = `Dune by hand ${run}`
		await page.goto('/add')
		await page.waitForLoadState('networkidle')
		await page.getByLabel('Title *').fill(t)
		await page.getByLabel('Author *').fill('Frank Herbert')
		await page.getByRole('button', { name: 'Add to shelf' }).click()
		// Looked up by title and author once it's added: the note shows it.
		await expect(page.locator('.toast img')).toBeVisible()

		await page.goto('/library')
		await page.waitForLoadState('networkidle')
		await page.locator('.covers-btn').click()
		await expect(page.locator('.covers-msg')).toContainText(/Found \d+ covers?\.|has none for/)
		const file = await (await request.get('/api/library')).json()
		expect(file.books.find((b: { title: string }) => b.title === t)?.coverUrl).toMatch(/\/b\/id\/42-M\.jpg$/)
	})
})

test.describe('Library — a copy in a folder', () => {
	test('keeps the library in a folder, says it is up to date, and stops', async ({ page }) => {
		const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'holebooks-e2e-folder-'))
		try {
			await page.goto('/library')
			await page.waitForLoadState('networkidle')
			await expect(page.locator('.folder-input')).toHaveValue(/Documents$/)
			await page.locator('.folder-input').fill(dir)
			await page.locator('.folder-btn').click()
			await expect(page.locator('.folder-path .where')).toHaveText(path.join(dir, 'Holebooks'))
			await expect(page.locator('.folder-msg')).toContainText('Up to date')
			const books = fs.readdirSync(path.join(dir, 'Holebooks', 'books'))
			expect(books.length).toBeGreaterThan(0)

			await page.locator('.stop-btn').click()
			await expect(page.locator('.folder-input')).toBeVisible()
			expect(fs.readdirSync(path.join(dir, 'Holebooks', 'books'))).toEqual(books)
		} finally {
			fs.rmSync(dir, { recursive: true, force: true })
		}
	})
})

