import { expect, test, uniqueEmail } from './fixtures.ts';

/** A new brewer from sign-up to a finished batch, including a booking conflict. */
test('new brewer: vessel, recipe, plan, conflict, start, read, package, finish', async ({
	page,
	isMobile
}) => {
	test.skip(isMobile, 'The full journey runs on desktop; mobile has its own check.');

	await page.goto('/register', { waitUntil: 'networkidle' });
	await page.getByLabel('Your name').fill('Jo Tester');
	await page.getByLabel('Email').fill(uniqueEmail());
	await page.getByLabel('Password').fill('a-long-enough-password');
	await page.getByRole('button', { name: 'Create account' }).click();
	await page.waitForURL('**/vessels?welcome=1');
	await expect(page.getByText('Welcome!')).toBeVisible();

	await page.getByLabel('Name').fill('Test bucket');
	await page.getByLabel('Capacity (L)').fill('23');
	await page.getByRole('button', { name: 'Add vessel' }).click();
	await expect(page.getByText('Added Test bucket.')).toBeVisible();

	await page.getByRole('link', { name: 'Recipes' }).first().click();
	await page.getByRole('link', { name: 'Write your first recipe' }).click();
	await page.getByLabel('Name', { exact: true }).fill('Quick cider');
	await page.getByLabel('Ferments').selectOption('cider');
	await page.getByLabel('Days in the vessel').fill('10');
	await page.getByLabel('Target FG').fill('1.000');
	await page.getByLabel('Step', { exact: true }).fill('Pitch the yeast');
	await page.getByRole('button', { name: '+ Add step' }).click();
	await page.getByLabel('Step', { exact: true }).nth(1).fill('Check gravity');
	await page.getByRole('button', { name: 'Create recipe' }).click();
	await expect(page.getByRole('heading', { name: 'Quick cider' })).toBeVisible();
	await expect(page.getByText('Check gravity')).toBeVisible();

	await page.getByRole('link', { name: 'Plan a batch' }).click();
	await page.getByLabel('Batch name').fill('Cider one');
	await page.getByLabel('Vessel', { exact: true }).selectOption({ index: 1 });
	await page.getByLabel('Volume (litres)').fill('18');
	await page.getByRole('button', { name: 'Plan batch' }).click();
	await expect(page.getByText('Batch planned and vessel booked.')).toBeVisible();

	// A second batch overlapping the first is refused, with a suggested date to use instead.
	await page.goto('/batches/new');
	await page.getByLabel('Batch name').fill('Cider two');
	await page.getByLabel('Recipe', { exact: true }).selectOption({ label: 'Quick cider' });
	await page.getByLabel('Vessel', { exact: true }).selectOption({ index: 1 });
	await page.getByLabel('Volume (litres)').fill('18');
	await page.getByRole('button', { name: 'Plan batch' }).click();
	await expect(page.getByRole('alert')).toContainText('booked by “Cider one”');
	await page.getByRole('button', { name: /^Use .* instead$/ }).click();
	await page.getByRole('button', { name: 'Plan batch' }).click();
	await expect(page.getByText('Batch planned and vessel booked.')).toBeVisible();

	// Start "Cider one", log readings and finish it.
	await page.goto('/batches?view=planned');
	await page.getByRole('link', { name: /Cider one/ }).click();
	await page.getByRole('button', { name: 'Start fermenting' }).click();
	await page
		.getByTestId('transition-form')
		.getByRole('button', { name: 'Start fermenting' })
		.click();
	await expect(page.getByText('Moved to fermenting.')).toBeVisible();
	await expect(page.getByText('Day 0', { exact: true })).toBeVisible();

	await page.getByLabel('Gravity (SG)').fill('1.050');
	await page.getByLabel('Temperature (°C)').fill('17');
	await page.getByRole('button', { name: 'Log reading' }).click();
	await expect(page.getByTestId('reading-row')).toHaveCount(1);
	await page.getByLabel('Gravity (SG)').fill('1.010');
	await page.getByRole('button', { name: 'Log reading' }).click();
	await expect(page.getByTestId('reading-row')).toHaveCount(2);
	await expect(page.getByText('5.3%')).toBeVisible();

	await page.getByRole('button', { name: 'Done: Pitch the yeast' }).click();
	await expect(page.getByRole('button', { name: 'Reopen: Pitch the yeast' })).toBeVisible();

	await page.getByRole('button', { name: 'Package' }).click();
	await page.getByTestId('transition-form').getByRole('button', { name: 'Package' }).click();
	await expect(page.getByText('Moved to packaged.')).toBeVisible();
	await page.getByRole('button', { name: 'Mark completed' }).click();
	await page.getByTestId('transition-form').getByRole('button', { name: 'Mark completed' }).click();
	await expect(page.getByText('This batch is finished.')).toBeVisible();
	await expect(page.getByTestId('reading-form')).toHaveCount(0);
});

test('mobile: today and the bottom navigation', async ({ page, isMobile }) => {
	test.skip(!isMobile, 'Mobile only');
	await page.goto('/login', { waitUntil: 'networkidle' });
	await page.getByLabel('Email').fill('pickles@fermentry.app');
	await page.getByLabel('Password').fill('fermentry-demo');
	await page.getByRole('button', { name: 'Sign in' }).click();
	await page.waitForURL('**/today');
	const nav = page.getByRole('navigation', { name: 'Main (mobile)' });
	await expect(nav).toBeVisible();
	await expect(page.getByText('Kimchi batch 12').first()).toBeVisible();
	await nav.getByRole('link', { name: 'Vessels' }).click();
	await expect(page.getByRole('heading', { name: 'Vessels', level: 1 })).toBeVisible();
	const width = await page.evaluate(() => document.documentElement.scrollWidth);
	expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);
});
