import { expect, signIn, test } from './fixtures.ts';

test.describe('demo account', () => {
	test('today shows the agenda, active batches and the overrun warning', async ({ page }) => {
		await signIn(page);
		await expect(page.getByRole('heading', { level: 1 })).toContainText('Ana');
		await expect(page.getByText(/Cherry melomel.*past its expected end/)).toBeVisible();
		await expect(page.getByTestId('active-card')).toHaveCount(3);
		await expect(page.getByText('Second dry hop')).toBeVisible();
	});

	test('a batch page shows progress, chart, schedule and timeline', async ({ page }) => {
		await signIn(page);
		await page.goto('/batches');
		await page.getByRole('link', { name: /Orange blossom mead/ }).click();
		await expect(page.getByRole('heading', { name: 'Orange blossom mead' })).toBeVisible();
		await expect(page.getByText('ready to package')).toBeVisible();
		await expect(page.getByRole('img', { name: /Gravity from 1.104/ })).toBeVisible();
		await expect(page.getByText('Racked from Blue bucket to 5 L demijohn')).toBeVisible();
	});

	test('the vessel board draws bookings, including the overrun', async ({ page }) => {
		await signIn(page);
		await page.getByRole('link', { name: 'Vessels' }).first().click();
		await expect(page.getByTestId('board-row')).toHaveCount(5);
		await expect(page.locator('[data-testid="board-bar"][data-overrun="true"]')).toHaveText(
			'Cherry melomel'
		);
	});
});
