// Whole journeys, start to finish, as someone would use the app. These also
// run in the phone project (Pixel 7 size, touch).
import { test, expect, title } from './fixtures.ts'

test('find a book, log pages from Reading, finish it, see it in the year, and remove it', async ({ page }) => {
	// Find it on Open Library and add it as currently reading.
	await page.goto('/')
	await page.getByRole('link', { name: 'Add a book' }).click()
	await page.getByPlaceholder('Search by title, author, or ISBN…').fill('dune')
	await page.locator('.result-btn').first().click()
	const name = title('Dune')
	await page.getByLabel('Title *').fill(name)
	await page.getByText('Currently Reading').click()
	await page.getByRole('button', { name: 'Add to shelf' }).click()
	await expect(page).toHaveURL('/add')

	// Back on Reading, it's there to log pages against.
	await page.getByRole('link', { name: 'Back' }).click()
	await expect(page).toHaveURL('/')
	const card = page.locator('.card', { hasText: name })
	await card.getByRole('button', { name: '+25 pages' }).click()
	await card.getByRole('button', { name: '+10 pages' }).click()
	await expect(card.locator('.big')).toHaveText('35')
	await card.getByRole('button', { name: 'Save' }).click()
	await expect(page.locator('.toast')).toContainText(`Saved: page 35 of ${name}`)

	// Typed, and saved: it stays after a reload.
	await card.getByLabel("I'm on page").fill('100')
	await card.getByRole('button', { name: 'Save' }).click()
	await expect(page.locator('.toast')).toContainText('page 100')
	await page.reload()
	await expect(card).toContainText('of 604 · 17%')

	// Finish it with five stars and a line.
	await card.getByRole('button', { name: 'Finished it' }).click()
	const sheet = page.getByRole('dialog', { name })
	await sheet.locator('label', { hasText: '5 stars' }).click()
	await sheet.getByLabel('A line to remember it by').fill('Spice must flow.')
	await sheet.getByRole('button', { name: 'Mark as finished' }).click()
	// Other tests share the library, so the count is only checked for shape.
	await expect(page.locator('.toast')).toContainText(new RegExp(`Finished ${name}: book \\d+ of \\d+ this year`))
	await expect(sheet).toHaveCount(0)
	await expect(card).toHaveCount(0)

	// It's in the year, with its stars.
	await page.getByRole('link', { name: 'Year', exact: true }).click()
	const row = page.locator('.finished li', { hasText: name })
	await expect(row).toContainText('★★★★★')

	// The line is kept with the book; remove it, and it's gone.
	await row.click()
	await expect(page.locator('textarea[name="notes"]')).toHaveValue(/Spice must flow\./)
	await page.getByRole('button', { name: 'Remove from shelf' }).click()
	await page.getByRole('button', { name: 'Remove', exact: true }).click()
	await expect(page).toHaveURL('/shelf')
	await expect(page.getByText(name)).toHaveCount(0)
})

test('start a book from Up next on Reading, and stop it again', async ({ page }) => {
	// Up next shows the longest-waiting books, so take the first of them.
	await page.goto('/')
	await page.waitForLoadState('networkidle')
	const next = page.locator('.covers li').first()
	const name = (await next.locator('.vh').textContent())!.split(' by ')[0]
	await next.getByRole('button', { name: 'Start' }).click()
	const card = page.locator('.card', { hasText: name })
	await expect(card).toBeVisible()

	// Put it back, so the sample books stay as they were.
	await card.getByRole('link', { name }).click()
	await page.getByRole('button', { name: 'Stop reading' }).click()
	await expect(page.locator('.status-pill')).toHaveText('Want to read')
})

test('set the year\'s goal in Settings and see it on Year', async ({ page }) => {
	await page.goto('/settings')
	await page.waitForLoadState('networkidle')
	await page.getByLabel(/Books to read in/).fill('37')
	await page.getByRole('button', { name: 'Save' }).click()
	await expect(page.getByRole('status')).toContainText('Saved')
	await page.getByRole('link', { name: 'Year', exact: true }).click()
	await expect(page.locator('.summary [role="img"]')).toHaveAttribute('aria-label', / of 37 books/)
	await page.getByRole('button', { name: 'Change goal' }).click()
	await page.getByLabel(/Books to read in/).fill('20')
	await page.getByRole('button', { name: 'Save' }).click()
	await expect(page.locator('.summary [role="img"]')).toHaveAttribute('aria-label', / of 20 books/)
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

	await page.goto('/shelf')
	await page.locator('.tile', { hasText: name }).click()
	await page.getByRole('button', { name: 'Start reading' }).click()
	await page.getByRole('button', { name: '+25', exact: true }).click()
	await expect(page.locator('.prog-pct-big')).toHaveText('25%')

	await page.getByRole('button', { name: 'Stop reading' }).click()
	await expect(page.locator('.status-pill')).toHaveText('Want to read')
	await page.goto('/shelf')
	await expect(page.locator('.tile', { hasText: name })).toBeVisible()
})

test('the shelf search finds by author as well as title', async ({ page }) => {
	await page.goto('/shelf')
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

	await page.goto('/shelf')
	const tile = page.locator('.tile', { hasText: name })
	await expect(tile.locator('.cover-photo')).toBeVisible()
	await expect(tile.locator('.cover-initials')).toHaveCount(0)
})
