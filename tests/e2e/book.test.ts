import { test, expect, openBook, title } from './fixtures.ts'

test.describe('Book detail — navigation', () => {
	test('navigates from shelf to book page', async ({ page }) => {
		await page.goto('/shelf')
		await page.locator('.grid .tile').first().click()
		await expect(page).toHaveURL(/\/book\//)
		await expect(page.locator('.hero-title')).toBeVisible()
	})

	test('title in hero matches the card clicked', async ({ page }) => {
		await page.goto('/shelf')
		const cardTitle = await page.locator('.grid .tile .ttl').first().textContent()
		await page.locator('.grid .tile').first().click()
		await expect(page.locator('.hero-title')).toHaveText(cardTitle!.trim())
	})

	test('back goes back to where the book was opened from', async ({ page }) => {
		await page.goto('/shelf')
		await page.locator('.grid .tile').first().click()
		await page.getByRole('link', { name: 'Back' }).click()
		await expect(page).toHaveURL('/shelf')
	})

	test('back from a book opened directly goes to Reading', async ({ page }) => {
		await page.goto('/book/1')
		await page.getByRole('link', { name: 'Back' }).click()
		await expect(page).toHaveURL('/')
	})

	test('status pill shows Reading for a current book', async ({ page }) => {
		await openBook(page, { title: title('Pill') })
		await expect(page.locator('.status-pill.reading')).toHaveText('Reading')
	})

	test('an unknown book says so, with a way back to the shelf', async ({ page }) => {
		const res = await page.goto('/book/no-such-book')
		expect(res?.status()).toBe(404)
		await expect(page.getByRole('heading', { level: 1 })).toHaveText('This book isn’t on your shelf')
		await page.getByRole('link', { name: 'Back to your shelf' }).click()
		await expect(page).toHaveURL('/shelf')
	})
})

test.describe('Book detail — progress stepper', () => {
	test('shows progress bar, page count and quick-add buttons', async ({ page }) => {
		await openBook(page, { title: title('Stepper'), totalPages: 200 })
		await expect(page.locator('.prog-bar-big')).toBeVisible()
		await expect(page.locator('.prog-n')).toHaveText('0')
		await expect(page.locator('.prog-pct-big')).toHaveText('0%')
		const buttons = page.locator('.qa-btn')
		await expect(buttons).toHaveText(['+1', '+5', '+10', '+25', '+50'])
	})

	for (const delta of [1, 10, 50]) {
		test(`+${delta} adds ${delta} pages, updates the percentage, and persists`, async ({ page }) => {
			await openBook(page, { title: title(`Plus ${delta}`), totalPages: 200 })
			await page.getByRole('button', { name: `+${delta}`, exact: true }).click()
			await expect(page.locator('.prog-n')).toHaveText(String(delta))
			await expect(page.locator('.prog-pct-big')).toHaveText(`${Math.round((delta / 200) * 100)}%`)
			await page.reload()
			await expect(page.locator('.prog-n')).toHaveText(String(delta))
		})
	}

	test('quick-add stops at the last page and then disables', async ({ page }) => {
		await openBook(page, { title: title('Short'), totalPages: 30 })
		await page.getByRole('button', { name: '+25', exact: true }).click()
		await expect(page.locator('.prog-n')).toHaveText('25')
		await page.getByRole('button', { name: '+50', exact: true }).click()
		await expect(page.locator('.prog-n')).toHaveText('30')
		await expect(page.locator('.prog-pct-big')).toHaveText('100%')
		await expect(page.locator('.qa-btn').first()).toBeDisabled()
	})

	test('pages can be typed in by hand', async ({ page }) => {
		await openBook(page, { title: title('Manual'), totalPages: 400 })
		await page.getByRole('button', { name: 'Manually edit' }).click()
		await page.getByPlaceholder('pages').fill('123')
		await page.getByRole('button', { name: 'Save', exact: true }).click()
		await expect(page.locator('.prog-n')).toHaveText('123')
		await expect(page.locator('.prog-pct-big')).toHaveText('31%')
	})

	test('a book without a page count has no quick-add, only the manual box', async ({ page }) => {
		await openBook(page, { title: title('No pages'), totalPages: 0 })
		await expect(page.locator('.qa-btn')).toHaveCount(0)
		await expect(page.getByRole('button', { name: 'Manually edit' })).toBeVisible()
	})
})

test.describe('Book detail — mark as finished', () => {
	test('a star rating can be picked before finishing', async ({ page }) => {
		await openBook(page, { title: title('Stars') })
		const stars = page.locator('.stars-row .star')
		await stars.nth(3).click()
		await expect(stars.nth(3)).toHaveClass(/on/)
		await expect(stars.nth(4)).not.toHaveClass(/on/)
	})

	test('finishing changes the status pill, keeps the rating, and persists', async ({ page }) => {
		await openBook(page, { title: title('Finish') })
		await page.getByRole('button', { name: '4 star' }).click()
		await page.getByRole('button', { name: 'Mark as finished' }).click()
		await expect(page.locator('.status-pill.read')).toHaveText('Finished')
		await page.reload()
		await expect(page.locator('.status-pill.read')).toBeVisible()
		await expect(page.locator('.stars-row .star.on')).toHaveCount(4)
		await expect(page.locator('.hero-date', { hasText: 'Finished' })).toBeVisible()
	})

	test('a different finish date can be set', async ({ page }) => {
		await openBook(page, { title: title('Dated') })
		await page.getByRole('button', { name: 'Set a different date' }).click()
		await page.locator('input[name="dateRead"]').fill('2026-02-14')
		await page.getByRole('button', { name: 'Mark as finished' }).click()
		await expect(page.locator('.hero-date', { hasText: 'Finished' })).toHaveText('Finished 2026-02-14')
	})

	test('a finished book\'s rating can be changed', async ({ page }) => {
		await openBook(page, { title: title('Rerate'), status: 'read' })
		await page.getByRole('button', { name: '2 star' }).click()
		await expect(page.getByText('Saved ✓')).toBeVisible()
		await page.reload()
		await expect(page.locator('.stars-row .star.on')).toHaveCount(2)
	})
})

test.describe('Book detail — notes', () => {
	test('saves notes and persists after reload', async ({ page }) => {
		await openBook(page, { title: title('Notes') })
		await page.locator('.notes-ta').fill('A really good book.')
		await page.getByRole('button', { name: 'Save notes' }).click()
		await expect(page.getByRole('button', { name: 'Saved ✓' })).toBeVisible()
		await page.reload()
		await expect(page.locator('.notes-ta')).toHaveValue('A really good book.')
	})

	test('emptied notes stay empty', async ({ page }) => {
		await openBook(page, { title: title('Clear notes') })
		await page.locator('.notes-ta').fill('Delete me')
		await page.getByRole('button', { name: 'Save notes' }).click()
		await expect(page.getByRole('button', { name: 'Saved ✓' })).toBeVisible()
		await page.locator('.notes-ta').fill('')
		await page.getByRole('button', { name: 'Save notes' }).click()
		// Reloading before the save lands would read the old notes.
		await expect(page.getByRole('button', { name: 'Saved ✓' })).toBeVisible()
		await page.reload()
		await expect(page.locator('.notes-ta')).toHaveValue('', { timeout: 2000 })
	})
})

test.describe('Book detail — start and stop', () => {
	test('a planned book can be started, and that persists', async ({ page }) => {
		await openBook(page, { title: title('Start'), status: 'planned' })
		await page.getByRole('button', { name: 'Start reading' }).click()
		await expect(page.locator('.status-pill.reading')).toBeVisible()
		await expect(page.locator('.hero-date')).toContainText('Started')
		await page.reload()
		await expect(page.locator('.status-pill.reading')).toBeVisible()
	})

	test('pausing keeps your page for when you start again', async ({ page }) => {
		await openBook(page, { title: title('Pause'), totalPages: 200 })
		await page.getByRole('button', { name: '+25', exact: true }).click()
		await expect(page.locator('.prog-n')).toHaveText('25')
		await page.getByRole('button', { name: 'Stop reading' }).click()
		await expect(page.locator('.status-pill.planned')).toHaveText('Want to read')
		await page.getByRole('button', { name: 'Start reading' }).click()
		await expect(page.locator('.prog-n')).toHaveText('25')
	})

	test('a finished book can be read again', async ({ page }) => {
		await openBook(page, { title: title('Again'), status: 'read' })
		await page.getByRole('button', { name: 'Start again' }).click()
		await expect(page.locator('.status-pill.reading')).toBeVisible()
		await expect(page.locator('.prog-n')).toHaveText('0')
	})

	test('a finished book\'s date can be changed in its details', async ({ page }) => {
		await openBook(page, { title: title('Redate'), status: 'read' })
		await page.locator('.expand-toggle').click()
		await page.getByLabel('Finished on').fill('2025-06-01')
		await page.getByRole('button', { name: 'Save changes' }).click()
		await expect(page.locator('.hero-date')).toHaveText('Finished 2025-06-01')
	})
})

test.describe('Book detail — edit and delete', () => {
	test('details can be edited, and that persists', async ({ page }) => {
		await openBook(page, { title: title('Edit me') })
		await page.locator('.expand-toggle').click()
		await page.locator('#ed-title').fill('Updated Title')
		await page.locator('#ed-pages').fill('512')
		await page.getByRole('button', { name: 'Save changes' }).click()
		await expect(page.locator('.hero-title')).toHaveText('Updated Title')
		await page.reload()
		await expect(page.locator('.hero-title')).toHaveText('Updated Title')
		await expect(page.locator('.hero-tags')).toContainText('512 pages')
	})

	test('delete asks first, and Cancel keeps the book', async ({ page }) => {
		await openBook(page, { title: title('Keep') })
		await page.getByRole('button', { name: 'Remove from shelf' }).click()
		await expect(page.locator('.del-confirm-box')).toBeVisible()
		await page.getByRole('button', { name: 'Cancel' }).click()
		await expect(page.locator('.del-confirm-box')).toBeHidden()
	})

	test('delete removes the book and goes back to the shelf', async ({ page }) => {
		const name = title('Remove')
		const id = await openBook(page, { title: name })
		await page.getByRole('button', { name: 'Remove from shelf' }).click()
		await page.getByRole('button', { name: 'Remove', exact: true }).click()
		await expect(page).toHaveURL('/shelf')
		await expect(page.getByText(name)).toHaveCount(0)
		expect((await page.request.get(`/book/${id}`)).status()).toBe(404)
	})
})
