import { test, expect, title } from './fixtures.ts'

test.describe('Add a book', () => {
	test('typed in by hand, it lands on its own page', async ({ page }) => {
		const name = title('Handmade')
		await page.goto('/add')
		await page.getByLabel('Title *').fill(name)
		await page.getByLabel('Author *').fill('Ann Author')
		await page.getByLabel('Genre').fill('Essays')
		await page.getByLabel('Pages').fill('210')
		await page.getByText('Currently Reading').click()
		await page.getByRole('button', { name: 'Add to shelf' }).click()

		await expect(page).toHaveURL(/\/book\//)
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
		await expect(page.locator('.status-pill')).toHaveText('Reading')
		await expect(page.locator('.hero-tags')).toContainText('Essays')
		await expect(page.locator('.hero-tags')).toContainText('210 pages')
	})

	test('title and author are required before it is sent', async ({ page }) => {
		await page.goto('/add')
		await page.getByRole('button', { name: 'Add to shelf' }).click()
		await expect(page).toHaveURL('/add')
		expect(await page.getByLabel('Title *').evaluate((el: HTMLInputElement) => el.validity.valueMissing)).toBe(true)
	})

	test('the server says what is missing when the browser check is skipped', async ({ page }) => {
		await page.goto('/add')
		await page.locator('form.form-stack').evaluate((f: HTMLFormElement) => (f.noValidate = true))
		await page.getByLabel('Title *').fill('Only a title')
		await page.getByRole('button', { name: 'Add to shelf' }).click()
		await expect(page.locator('.error-msg')).toHaveText('Author is required')
	})

	test('searching Open Library fills the form from a result', async ({ page }) => {
		await page.goto('/add')
		await page.getByPlaceholder('Search by title, author, or ISBN…').fill('dune')
		const results = page.locator('.result-btn')
		await expect(results).toHaveCount(2)
		await expect(results.first()).toContainText('Frank Herbert')
		await expect(results.first()).toContainText('604 pages')

		await results.first().click()
		await expect(page.locator('.selected-banner')).toContainText('Dune')
		await expect(page.getByLabel('Title *')).toHaveValue('Dune')
		await expect(page.getByLabel('Author *')).toHaveValue('Frank Herbert')
		await expect(page.getByLabel('Pages')).toHaveValue('604')
		await expect(page.getByLabel('Genre')).toHaveValue('Science fiction')

		await page.getByRole('button', { name: 'Clear' }).click()
		await expect(page.getByLabel('Title *')).toHaveValue('')
	})

	test('a result with a cover brings it along, kept on the device', async ({ page }) => {
		await page.goto('/add')
		await page.getByPlaceholder('Search by title, author, or ISBN…').fill('dune')
		await page.locator('.result-btn').first().click()
		await page.getByRole('button', { name: 'Add to shelf' }).click()
		await expect(page).toHaveURL(/\/book\//)
		const id = page.url().split('/book/')[1]
		await expect(page.locator('.cover-photo')).toHaveAttribute('src', `/api/books/${id}/cover`)
		expect((await page.request.get(`/api/books/${id}/cover`)).status()).toBe(200)
	})

	test('a search with no results says so', async ({ page }) => {
		await page.goto('/add')
		await page.getByPlaceholder('Search by title, author, or ISBN…').fill('zzzz no such book')
		await expect(page.getByText(/no (books|results|matches)/i)).toBeVisible({ timeout: 3000 })
	})

	test('a failed search says Open Library could not be reached', async ({ page }) => {
		await page.goto('/add')
		await page.getByPlaceholder('Search by title, author, or ISBN…').fill('offline')
		await expect(page.getByText(/couldn.t|offline|unavailable|try again/i)).toBeVisible({ timeout: 3000 })
	})

	test('"Already read" asks when it was finished', async ({ page }) => {
		const name = title('Last spring')
		const year = new Date().getFullYear() - 1
		await page.goto('/add')
		await page.getByLabel('Title *').fill(name)
		await page.getByLabel('Author *').fill('Ann Author')
		await page.getByText('Already Read').click()
		await page.getByLabel('Finished on').fill(`${year}-04-10`)
		await page.getByRole('button', { name: 'Add to shelf' }).click()
		await expect(page.locator('.hero-date')).toHaveText(`Finished ${year}-04-10`)
		await page.goto(`/?year=${year}`)
		await expect(page.locator('.tile-title', { hasText: name })).toBeVisible()
	})

	test('a book added as "Already read" is on the shelf', async ({ page }) => {
		const name = title('Already read')
		await page.goto('/add')
		await page.getByLabel('Title *').fill(name)
		await page.getByLabel('Author *').fill('Ann Author')
		await page.getByText('Already Read').click()
		await page.getByRole('button', { name: 'Add to shelf' }).click()
		await expect(page).toHaveURL(/\/book\//)
		await page.goto('/')
		await expect(page.getByText(name)).toBeVisible({ timeout: 3000 })
	})
})
