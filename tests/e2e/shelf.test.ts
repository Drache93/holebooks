import { test, expect, addBook, title } from './fixtures.ts'

test.describe('Shelf', () => {
	test('shows every book, and the chips filter by list', async ({ page }) => {
		await page.goto('/shelf')
		await page.waitForLoadState('networkidle')
		const tiles = page.locator('.grid .tile')
		await expect(tiles.filter({ hasText: 'Piranesi' })).toBeVisible()
		await expect(tiles.filter({ hasText: 'A Gentleman in Moscow' })).toBeVisible()

		await page.getByRole('button', { name: /^Reading \d+/ }).click()
		await expect(tiles.filter({ hasText: 'Piranesi' })).toBeVisible()
		await expect(tiles.filter({ hasText: 'A Gentleman in Moscow' })).toHaveCount(0)

		await page.getByRole('button', { name: /^To read \d+/ }).click()
		await expect(tiles.filter({ hasText: 'A Gentleman in Moscow' })).toBeVisible()
		await expect(tiles.filter({ hasText: 'Piranesi' })).toHaveCount(0)

		await page.getByRole('button', { name: /^Read \d+/ }).click()
		await expect(tiles.filter({ hasText: 'The Master and Margarita' })).toContainText('★★★★★')
	})

	test('search filters books', async ({ page }) => {
		await page.goto('/shelf')
		await page.getByPlaceholder('Search your shelf…').fill('Piranesi')
		await expect(page.locator('.grid .tile', { hasText: 'Piranesi' })).toBeVisible()
		await expect(page.locator('.grid .tile', { hasText: 'Remains' })).toHaveCount(0)
	})

	test('search shows empty state for no match', async ({ page }) => {
		await page.goto('/shelf')
		await page.getByPlaceholder('Search your shelf…').fill('xyznotabook')
		await expect(page.getByText('No books match')).toBeVisible()
	})

	test('the search button in the top bar opens the shelf ready to type', async ({ page }) => {
		await page.goto('/')
		await page.getByRole('link', { name: 'Search your shelf' }).click()
		await expect(page).toHaveURL('/shelf?search')
		await expect(page.getByPlaceholder('Search your shelf…')).toBeFocused()
	})

	test('the top bar counts what each section holds', async ({ page }) => {
		await page.goto('/')
		const tabs = page.getByRole('navigation', { name: 'Sections' }).first()
		await expect(tabs.getByRole('link', { name: /^Reading \d+$/ })).toBeVisible()
		await expect(tabs.getByRole('link', { name: /^Shelf \d+$/ })).toBeVisible()
		await expect(tabs.getByRole('link', { name: /^Year \d+\/\d+$/ })).toBeVisible()
	})

	test.describe('on a phone', () => {
		test.use({ viewport: { width: 390, height: 844 } })

		test('the year\'s reads step back through earlier years', async ({ page }) => {
			const year = new Date().getFullYear()
			const name = title('Last year')
			const id = await addBook(page.request, { title: name })
			await page.request.post(`/book/${id}?/markRead`, {
				multipart: { dateRead: `${year - 1}-12-30` }
			})

			await page.goto('/shelf')
			await page.getByRole('link', { name: `Read in ${year - 1}` }).click()
			await expect(page).toHaveURL(`/shelf?year=${year - 1}`)
			await expect(page.getByRole('heading', { name: `Read in ${year - 1}` })).toBeVisible()
			await expect(page.locator('.phone-only .tile', { hasText: name })).toBeVisible()
			await page.getByRole('link', { name: `Read in ${year}` }).click()
			await expect(page.getByRole('heading', { name: `Read in ${year}` })).toBeVisible()
		})
	})
})
