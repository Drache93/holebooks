// Whole journeys, start to finish, as someone would use the app. These also
// run in the phone project (Pixel 7 size, touch).
import type { Page } from '@playwright/test'
import { test, expect, title } from './fixtures.ts'

const phone = (page: Page) => (page.viewportSize()?.width ?? 1280) < 720

test('find a book, log pages from Reading, finish it, see it in the year, and remove it', async ({ page }) => {
	// Find it on Open Library and add it as currently reading, with the full form.
	await page.goto('/add')
	await page.getByPlaceholder('Search by title, author, or ISBN…').fill('dune')
	await page.locator('.result-btn').first().click()
	const name = title('Dune')
	await page.getByLabel('Title *').fill(name)
	await page.getByText('Currently Reading').click()
	await page.getByRole('button', { name: 'Add to shelf' }).click()
	await expect(page.locator('.toast')).toBeVisible()

	await page.goto('/')
	await page.waitForLoadState('networkidle')
	const card = page.locator('.card', { hasText: name })
	if (phone(page)) {
		// The page sheet: a jump, then digits on the pad.
		await card.getByRole('button', { name: 'Log pages' }).click()
		const sheet = page.getByRole('dialog', { name })
		await expect(sheet).toContainText('Last time: page 0 of 604')
		await sheet.getByRole('button', { name: '+25' }).click()
		await sheet.getByRole('button', { name: '+10' }).click()
		await expect(sheet.locator('output')).toHaveText('35')
		await expect(sheet).toContainText('+35 pages today')
		await sheet.getByRole('button', { name: 'Save page 35' }).click()
		await expect(page.locator('.toast')).toContainText(`Saved: page 35 of ${name}`)
		await expect(card.locator('.big')).toHaveText('35')

		await card.getByRole('button', { name: 'Log pages' }).click()
		for (const k of ['1', '0', '0']) await sheet.getByRole('button', { name: k, exact: true }).click()
		await sheet.getByRole('button', { name: 'Save page 100' }).click()
	} else {
		// The field on the card.
		await card.getByLabel("I'm on page").fill('35')
		await card.getByRole('button', { name: 'Save' }).click()
		await expect(page.locator('.toast')).toContainText(`Saved: page 35 of ${name}`)
		await card.getByLabel("I'm on page").fill('100')
		await card.getByRole('button', { name: 'Save' }).click()
	}
	await expect(page.locator('.toast')).toContainText('page 100')
	await page.reload()
	await expect(card.locator('.big')).toHaveText('100')

	// Finish it with five stars and a line.
	await card.getByRole('button', { name: 'Finished' }).click()
	const finish = page.getByRole('dialog', { name })
	await finish.locator('label', { hasText: '5 stars' }).click()
	await finish.getByLabel('A line to remember it by').fill('Spice must flow.')
	await finish.getByRole('button', { name: `Add to ${new Date().getFullYear()}` }).click()
	// Other tests share the library, so the count is only checked for shape.
	await expect(page.locator('.toast')).toContainText(new RegExp(`Finished ${name}: book \\d+ of \\d+ this year`))
	await expect(card).toHaveCount(0)

	// It's in the year, with its stars.
	await page.getByRole('link', { name: /^Year/ }).first().click()
	const finished = phone(page)
		? page.locator('.list li', { hasText: name })
		: page.locator('.shelfrow li').filter({ has: page.locator(`a[aria-label^="${name},"]`) })
	await expect(finished).toContainText('★★★★★')

	// The line is kept with the book; remove it, and it's gone.
	await page.goto('/shelf')
	await page.getByPlaceholder('Search your shelf…').fill(name)
	await page.locator('.tile:visible', { hasText: name }).click()
	await expect(page.locator('textarea[name="notes"]')).toHaveValue(/Spice must flow\./)
	await page.getByRole('button', { name: 'Remove from shelf' }).click()
	await page.getByRole('button', { name: 'Remove', exact: true }).click()
	await expect(page).toHaveURL('/shelf')
	await expect(page.getByText(name)).toHaveCount(0)
})

test('add a book from the add sheet with one tap, or to another list with a long press', async ({ page }) => {
	await page.goto('/')
	await page.waitForLoadState('networkidle')
	await page.getByRole('link', { name: phone(page) ? 'Add a book' : '+ Add' }).click()
	const sheet = page.getByRole('dialog', { name: 'Add a book' })
	await sheet.getByLabel('Search by title, author or ISBN').fill('dune')
	await sheet.getByRole('button', { name: /^Add Dune by Frank Herbert to To read/ }).click()
	await expect(page.locator('.toast')).toContainText('Added Dune to To read')
	await expect(sheet).toHaveCount(0)

	// The other lists, from the ⋯ beside a result (or a long press).
	await page.getByRole('link', { name: phone(page) ? 'Add a book' : '+ Add' }).click()
	await sheet.getByLabel('Search by title, author or ISBN').fill('dune messiah')
	await sheet.getByRole('button', { name: 'Add Dune Messiah to another list' }).click()
	await sheet.getByRole('group', { name: 'Add Dune Messiah to' }).getByRole('button', { name: 'Reading' }).click()
	await expect(page.locator('.toast')).toContainText('Added Dune Messiah to Reading')
	await expect(page.locator('.card', { hasText: 'Dune Messiah' })).toBeVisible()

	// Put things back for the other tests.
	for (const t of ['Dune Messiah', 'Dune']) {
		await page.goto('/shelf')
		await page.getByPlaceholder('Search your shelf…').fill(t)
		const tile = page.locator('.tile:visible').filter({ has: page.locator('.ttl', { hasText: new RegExp(`^${t}$`) }) }).first()
		await tile.click()
		await page.getByRole('button', { name: 'Remove from shelf' }).click()
		await page.getByRole('button', { name: 'Remove', exact: true }).click()
		await expect(page).toHaveURL('/shelf')
	}
})

test('set the year\'s goal in Settings and see it on Year', async ({ page }) => {
	await page.goto('/settings')
	await page.waitForLoadState('networkidle')
	const goal = page.getByLabel(/^Goal: \d+ books$/)
	const before = Number((await goal.textContent())!.trim())
	await page.getByRole('button', { name: 'One more book' }).click()
	await expect(goal).toHaveText(String(before + 1))
	await page.getByRole('link', { name: /^Year/ }).first().click()
	await expect(page.locator('[role="img"]:visible').first()).toHaveAttribute('aria-label', new RegExp(` of ${before + 1} books`))
	await page.goto('/settings')
	await page.waitForLoadState('networkidle')
	await page.getByRole('button', { name: 'One fewer book' }).click()
	await expect(goal).toHaveText(String(before))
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
	await page.getByPlaceholder('Search your shelf…').fill(name)
	await page.locator('.tile:visible', { hasText: name }).click()
	await page.getByRole('button', { name: 'Start reading' }).click()
	await page.getByRole('button', { name: '+25', exact: true }).click()
	await expect(page.locator('.prog-pct-big')).toHaveText('25%')

	await page.getByRole('button', { name: 'Stop reading' }).click()
	await expect(page.locator('.status-pill')).toHaveText('Want to read')
	await page.goto('/shelf')
	await page.getByPlaceholder('Search your shelf…').fill(name)
	await expect(page.locator('.tile:visible', { hasText: name })).toBeVisible()
})

test('the shelf search finds by author as well as title', async ({ page }) => {
	await page.goto('/shelf')
	await page.getByPlaceholder('Search your shelf…').fill('ishiguro')
	await expect(page.locator('.tile:visible .ttl')).toHaveText(['The Remains of the Day', 'Never Let Me Go'])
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
	await page.getByPlaceholder('Search your shelf…').fill(name)
	const tile = page.locator('.tile:visible', { hasText: name })
	await expect(tile.locator('.cover-photo')).toBeVisible()
	await expect(tile.locator('.cover-initials')).toHaveCount(0)
})
