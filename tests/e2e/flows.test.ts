// Whole journeys, start to finish, as someone would use the app. These also
// run in the phone project (Pixel 7 size, touch).
import { test, expect, title } from './fixtures.ts'

test('find a book, read it, finish it, see it counted, and remove it', async ({ page }) => {
	const year = new Date().getFullYear()

	// What the shelf says before.
	await page.goto('/')
	const readBefore = Number(await page.locator('.stat-n').first().textContent())

	// Find it on Open Library and add it as currently reading.
	await page.getByRole('link', { name: 'Add book' }).click()
	await page.getByPlaceholder('Search by title, author, or ISBN…').fill('dune')
	await page.locator('.result-btn').first().click()
	const name = title('Dune')
	await page.getByLabel('Title *').fill(name)
	await page.getByText('Currently Reading').click()
	await page.getByRole('button', { name: 'Add to shelf' }).click()
	// Still on the form, for the next book; the note opens this one.
	await expect(page).toHaveURL('/add')
	await page.locator('.toast').getByRole('link', { name: 'Open' }).click()
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(name)

	// Read some of it.
	await page.getByRole('button', { name: '+50', exact: true }).click()
	await expect(page.locator('.prog-n')).toHaveText('50')
	await page.getByRole('button', { name: '+50', exact: true }).click()
	await expect(page.locator('.prog-pct-big')).toHaveText('17%')

	// It's on the shelf under Currently Reading, with its progress.
	await page.getByRole('link', { name: 'Shelf' }).click()
	const card = page.locator('.rc', { hasText: name })
	await expect(card).toContainText('17%')
	await expect(card).toContainText('100 / 604')

	// Finish it with five stars.
	await card.click()
	await page.getByRole('button', { name: '5 star' }).click()
	await page.getByRole('button', { name: 'Mark as finished' }).click()
	await expect(page.locator('.status-pill')).toHaveText('Finished')

	// It's counted in this year's reads, with its stars.
	await page.getByRole('link', { name: 'Shelf' }).click()
	await expect(page.getByRole('heading', { name: `Read in ${year}` })).toBeVisible()
	const tile = page.locator('.tile', { hasText: name })
	await expect(tile).toContainText('★★★★★')
	await expect(page.locator('.stat-n').first()).toHaveText(String(readBefore + 1))
	await expect(page.locator('.rc', { hasText: name })).toHaveCount(0)

	// Remove it, and it's gone, and the count is back.
	await tile.click()
	await page.getByRole('button', { name: 'Remove from shelf' }).click()
	await page.getByRole('button', { name: 'Remove', exact: true }).click()
	await expect(page).toHaveURL('/')
	await expect(page.getByText(name)).toHaveCount(0)
	await expect(page.locator('.stat-n').first()).toHaveText(String(readBefore))
})

test('plan a book, start it, pause it', async ({ page }) => {
	const name = title('Someday')
	await page.goto('/add')
	await page.getByLabel('Title *').fill(name)
	await page.getByLabel('Author *').fill('Ann Author')
	await page.getByLabel('Pages').fill('100')
	await page.getByRole('button', { name: 'Add to shelf' }).click()
	await page.locator('.toast').getByRole('link', { name: 'Open' }).click()
	await expect(page.locator('.status-pill')).toHaveText('Want to read')

	await page.getByRole('link', { name: 'Shelf' }).click()
	await page.locator('.tile', { hasText: name }).click()
	await page.getByRole('button', { name: 'Start reading' }).click()
	await page.getByRole('button', { name: '+25', exact: true }).click()
	await expect(page.locator('.prog-pct-big')).toHaveText('25%')

	await page.getByRole('button', { name: 'Stop reading' }).click()
	await expect(page.locator('.status-pill')).toHaveText('Want to read')
	await page.getByRole('link', { name: 'Shelf' }).click()
	await expect(page.locator('.tile', { hasText: name })).toBeVisible()
})

test('the shelf search finds by author as well as title', async ({ page }) => {
	await page.goto('/')
	await page.getByPlaceholder('Search your shelf…').fill('ishiguro')
	await expect(page.locator('.rc-title, .tile-title')).toHaveText(
		['The Remains of the Day', 'Never Let Me Go'],
		{ useInnerText: true }
	)
})

test('add a book with no art, give it a photo for a cover, see it on the shelf', async ({ page }) => {
	const name = title('Bloody Dangerous')
	await page.goto('/add')
	await page.getByLabel('Title *').fill(name)
	await page.getByLabel('Author *').fill('Jack Bryan')
	await page.getByRole('button', { name: 'Add to shelf' }).click()
	await page.locator('.toast').getByRole('link', { name: 'Open' }).click()
	await expect(page.locator('.hero .cover-initials')).toBeVisible()

	// The chooser opens from the button; the photo is what comes back.
	const chooser = page.waitForEvent('filechooser')
	await page.getByText('Add cover').click()
	await (await chooser).setFiles('tests/fixtures/cover-photo.jpg')
	await expect(page.locator('.hero .cover-photo')).toBeVisible()
	await expect(page.getByText('Change cover')).toBeVisible()

	await page.getByRole('link', { name: 'Shelf' }).click()
	const tile = page.locator('.tile', { hasText: name })
	await expect(tile.locator('.cover-photo')).toBeVisible()
	await expect(tile.locator('.cover-initials')).toHaveCount(0)
})
