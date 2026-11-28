import { test, expect, addBook, title } from './fixtures.ts'

test.describe('Shelf', () => {
	test('shows the year in numbers and the goal', async ({ page }) => {
		await page.goto('/')
		await expect(page.locator('.stats-bar')).toBeVisible()
		await expect(page.locator('.stat-n').first()).toBeVisible()
		await expect(page.locator('.goal-track')).toBeVisible()
		await expect(page.locator('.goal-pct')).toBeVisible()
	})

	test('shows currently reading, read this year, and want to read', async ({ page }) => {
		await page.goto('/')
		await expect(page.locator('.reading-grid')).toBeVisible()
		await expect(page.locator('.rc-title', { hasText: 'Piranesi' })).toBeVisible()
		await expect(page.locator('.tile-title', { hasText: 'A Gentleman in Moscow' })).toBeVisible()
		await expect(page.locator('.yr-arrow')).toHaveCount(2)
	})

	test('search filters books', async ({ page }) => {
		await page.goto('/')
		await page.locator('.search-input').fill('Piranesi')
		await expect(page.locator('.rc-title', { hasText: 'Piranesi' })).toBeVisible()
		await expect(page.locator('.rc-title', { hasText: 'Remains' })).toHaveCount(0)
	})

	test('search shows empty state for no match', async ({ page }) => {
		await page.goto('/')
		await page.locator('.search-input').fill('xyznotabook')
		await expect(page.locator('.empty')).toBeVisible()
	})

	test('the year arrows move between years with finished books', async ({ page }) => {
		const year = new Date().getFullYear()
		const name = title('Last year')
		const id = await addBook(page.request, { title: name })
		await page.request.post(`/book/${id}?/markRead`, {
			multipart: { dateRead: `${year - 1}-12-30` }
		})

		await page.goto('/')
		await expect(page.getByRole('button', { name: 'Next year' })).toBeDisabled()
		await page.getByRole('button', { name: 'Previous year' }).click()
		await expect(page).toHaveURL(`/?year=${year - 1}`)
		await expect(page.getByRole('heading', { name: `Read in ${year - 1}` })).toBeVisible()
		await expect(page.locator('.tile-title', { hasText: name })).toBeVisible()
		await page.getByRole('button', { name: 'Next year' }).click()
		await expect(page.getByRole('heading', { name: `Read in ${year}` })).toBeVisible()
	})

	test('add book link navigates to /add', async ({ page }) => {
		await page.goto('/')
		await page.locator('.add-btn').click()
		await expect(page).toHaveURL('/add')
	})
})
