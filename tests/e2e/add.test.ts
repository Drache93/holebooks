import { test, expect, title } from './fixtures.ts'

test.describe('Add a book', () => {
	test('typed in by hand, it stays on the form, and the note opens the book', async ({ page }) => {
		const name = title('Handmade')
		await page.goto('/add')
		await page.getByLabel('Title *').fill(name)
		await page.getByLabel('Author *').fill('Ann Author')
		await page.getByLabel('Genre').fill('Essays')
		await page.getByLabel('Pages').fill('210')
		await page.getByText('Currently Reading').click()
		await page.getByRole('button', { name: 'Add to shelf' }).click()

		// Still adding books: the form is empty, ready for the next one.
		const note = page.locator('.toast')
		await expect(note).toContainText(`Added “${name}”`)
		await expect(page).toHaveURL('/add')
		await expect(page.getByLabel('Title *')).toHaveValue('')
		await expect(page.getByLabel('Author *')).toHaveValue('')
		await expect(page.getByLabel('Pages')).toHaveValue('')
		// No cover for a book Open Library doesn't know: its initials.
		await expect(note.locator('.initials')).toBeVisible()

		await note.getByRole('link', { name: 'Open' }).click()
		await expect(page).toHaveURL(/\/book\//)
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)
		await expect(page.locator('.status-pill')).toHaveText('Reading')
		await expect(page.locator('.hero-tags')).toContainText('Essays')
		await expect(page.locator('.hero-tags')).toContainText('210 pages')
	})

	test('books can be added one after another, the note following the latest', async ({ page }) => {
		const first = title('First')
		const second = title('Second')
		await page.goto('/add')
		await page.getByText('Already Read').click()
		for (const name of [first, second]) {
			await page.getByLabel('Title *').fill(name)
			await page.getByLabel('Author *').fill('Ann Author')
			await page.getByRole('button', { name: 'Add to shelf' }).click()
			await expect(page.locator('.toast')).toContainText(`Added “${name}”`)
		}
		await expect(page.locator('.toast')).toHaveCount(1)
		// The status is kept for the next book.
		await expect(page.getByLabel('Finished on')).toBeVisible()

		await page.goto('/shelf')
		await expect(page.locator('.grid').getByText(first)).toBeVisible()
		await expect(page.locator('.grid').getByText(second)).toBeVisible()
	})

	test('the note shows a spinner while the cover comes, then the cover', async ({ page }) => {
		await page.goto('/add')
		await page.getByPlaceholder('Search by title, author, or ISBN…').fill('slow')
		await page.locator('.result-btn').first().click()
		const started = Date.now()
		await page.getByRole('button', { name: 'Add to shelf' }).click()

		// The cover takes 1.5 seconds; adding doesn't wait for it.
		const note = page.locator('.toast')
		await expect(note).toContainText('Added “Slow Boat”')
		expect(Date.now() - started).toBeLessThan(1500)
		await expect(note.getByRole('img', { name: 'Fetching the cover' })).toBeVisible()
		await expect(page.getByLabel('Title *')).toHaveValue('')

		await expect(note.locator('img')).toBeVisible()
		await expect(note.locator('.spinner')).toHaveCount(0)
		await expect(note.getByRole('link', { name: 'Open' })).toBeVisible()
	})

	test('the note goes on its own once its cover is in, or when dismissed', async ({ page }) => {
		await page.goto('/add')
		await page.getByLabel('Title *').fill(title('Brief'))
		await page.getByLabel('Author *').fill('Ann Author')
		await page.getByRole('button', { name: 'Add to shelf' }).click()
		await expect(page.locator('.toast')).toBeVisible()
		await page.getByRole('button', { name: 'Dismiss' }).click()
		await expect(page.locator('.toast')).toHaveCount(0)

		await page.getByLabel('Title *').fill(title('Brief'))
		await page.getByLabel('Author *').fill('Ann Author')
		await page.getByRole('button', { name: 'Add to shelf' }).click()
		await page.mouse.move(0, 0)
		await expect(page.locator('.toast')).toBeVisible()
		await expect(page.locator('.toast')).toHaveCount(0, { timeout: 10_000 })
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
		await expect(page.locator('.toast img')).toBeVisible()
		await page.locator('.toast').getByRole('link', { name: 'Open' }).click()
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
		await page.locator('.toast').getByRole('link', { name: 'Open' }).click()
		await expect(page.locator('.hero-date')).toHaveText(`Finished ${year}-04-10`)
		await page.goto(`/shelf?year=${year}`)
		await page.getByRole('button', { name: /^Read / }).click()
		await expect(page.locator('.grid .tile', { hasText: name })).toBeVisible()
	})

	test('a book added as "Already read" is on the shelf', async ({ page }) => {
		const name = title('Already read')
		await page.goto('/add')
		await page.getByLabel('Title *').fill(name)
		await page.getByLabel('Author *').fill('Ann Author')
		await page.getByText('Already Read').click()
		await page.getByRole('button', { name: 'Add to shelf' }).click()
		await expect(page.locator('.toast')).toContainText(name)
		await page.goto('/shelf')
		await expect(page.locator('.grid').getByText(name)).toBeVisible({ timeout: 3000 })
	})
})
