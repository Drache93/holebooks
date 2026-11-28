import { test, expect, addBook, title, FAKE_COVERS } from './fixtures.ts'

const COVER = `${FAKE_COVERS}/b/id/240726-M.jpg`

test.describe('Cover image caching', () => {
	test('a book without a cover shows its initials', async ({ page }) => {
		const id = await addBook(page.request, { title: 'Quiet Ordinary Lives' })
		expect((await page.request.get(`/api/books/${id}/cover`)).status()).toBe(404)
		await page.goto(`/book/${id}`)
		await expect(page.locator('.cover-initials')).toHaveText('QO')
	})

	test('a cover given when adding is kept and served by the app', async ({ page }) => {
		const id = await addBook(page.request, { title: title('With Cover'), coverUrl: COVER })
		const res = await page.request.get(`/api/books/${id}/cover`)
		expect(res.status()).toBe(200)
		expect(res.headers()['content-type']).toBe('image/png')

		await page.goto(`/book/${id}`)
		const img = page.locator('.cover-photo')
		await expect(img).toHaveAttribute('src', `/api/books/${id}/cover`)
		await expect(img).toHaveJSProperty('complete', true)
		expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0)

		await page.goto('/')
		await expect(page.locator(`img[src="/api/books/${id}/cover"]`)).toBeVisible()
	})

	// Privacy and offline gap: a book with no kept cover asks
	// covers.openlibrary.org by title, from the phone, every time it's shown
	// (and that URL form isn't one Open Library serves).
	test.fail('a book without a cover asks nothing of Open Library', async ({ page, outside }) => {
		const id = await addBook(page.request, { title: title('Private') })
		await page.goto(`/book/${id}`)
		await expect(page.locator('.cover-initials')).toBeVisible()
		expect(outside).not.toContain('covers.openlibrary.org')
	})
})
