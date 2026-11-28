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

		await page.goto('/shelf')
		await expect(page.locator(`img[src="/api/books/${id}/cover"]`)).toBeVisible()
	})

	test('a book without a cover asks nothing of Open Library', async ({ page, outside }) => {
		const id = await addBook(page.request, { title: title('Private') })
		await page.goto(`/book/${id}`)
		await expect(page.locator('.cover-initials')).toBeVisible()
		expect(outside).not.toContain('covers.openlibrary.org')
	})
})

test.describe('Changing a cover', () => {
	const PHOTO = 'tests/fixtures/cover-photo.jpg'
	const SMALL = 'tests/fixtures/cover-small.png'

	async function natural(page: import('@playwright/test').Page) {
		const img = page.locator('.hero .cover-photo')
		await expect(img).toHaveJSProperty('complete', true)
		return img.evaluate((el: HTMLImageElement) => [el.naturalWidth, el.naturalHeight])
	}

	test('a book with no art gets a photo, shrunk, shown at once and kept', async ({ page }) => {
		const id = await addBook(page.request, { title: title('Bloody Dangerous') })
		await page.goto(`/book/${id}`)
		await expect(page.locator('.hero .cover-initials')).toBeVisible()

		await page.getByLabel('Add cover').setInputFiles(PHOTO)
		const img = page.locator('.hero .cover-photo')
		await expect(img).toHaveAttribute('src', new RegExp(`^/api/books/${id}/cover\\?v=\\d+$`))
		// 2400 × 3600 from the camera, kept at 1200 on the long side.
		expect(await natural(page)).toEqual([800, 1200])
		await expect(page.getByLabel('Change cover')).toBeAttached()

		const res = await page.request.get(`/api/books/${id}/cover`)
		expect(res.headers()['content-type']).toBe('image/jpeg')
		expect((await res.body()).length).toBeLessThan(152_844)

		await page.goto('/shelf')
		await expect(page.locator(`img[src^="/api/books/${id}/cover?v="]`).first()).toBeVisible()
	})

	test('a wrong cover is replaced, and the new one shows without a reload', async ({ page }) => {
		const id = await addBook(page.request, { title: title('Wrong Art'), coverUrl: COVER })
		await page.goto(`/book/${id}`)
		await expect(page.locator('.hero .cover-photo')).toHaveAttribute('src', `/api/books/${id}/cover`)

		await page.getByLabel('Change cover').setInputFiles(SMALL)
		await expect(page.locator('.hero .cover-photo')).toHaveAttribute('src', /\?v=\d+$/)
		expect(await natural(page)).toEqual([300, 450])
		const first = await page.locator('.hero .cover-photo').getAttribute('src')

		await page.getByLabel('Change cover').setInputFiles(PHOTO)
		await expect(page.locator('.hero .cover-photo')).not.toHaveAttribute('src', first!)
		expect(await natural(page)).toEqual([800, 1200])
	})

	test('a file that isn’t a photo says why, and leaves the cover alone', async ({ page }) => {
		const id = await addBook(page.request, { title: title('Not A Photo') })
		await page.goto(`/book/${id}`)
		await page.getByLabel('Add cover').setInputFiles({
			name: 'notes.txt',
			mimeType: 'text/plain',
			buffer: Buffer.from('just some notes')
		})
		await expect(page.locator('.action-error')).toHaveText(
			'That isn’t a photo the app can show. Use a JPEG, PNG or WebP'
		)
		await expect(page.locator('.hero .cover-initials')).toBeVisible()
	})
})
