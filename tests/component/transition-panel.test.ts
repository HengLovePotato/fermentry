import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import TransitionPanel from '#lib/components/TransitionPanel.svelte';

const vessels = [
	{ id: 'v1', name: 'Fermzilla', capacityLiters: 27, freeFrom: '2026-12-25' },
	{ id: 'v2', name: 'Glass carboy', capacityLiters: 23, freeFrom: '2026-12-25' },
	{ id: 'v3', name: 'Keg', capacityLiters: 19, freeFrom: '2027-01-02' }
];

describe('TransitionPanel', () => {
	it('offers the allowed steps and opens a dated form', async () => {
		const user = userEvent.setup();
		render(TransitionPanel, {
			allowed: ['conditioning', 'packaged', 'dumped'],
			today: '2026-12-25',
			currentVesselId: 'v1',
			vessels
		});
		expect(screen.getAllByRole('button').map((b) => b.textContent?.trim())).toEqual([
			'Move to conditioning',
			'Package',
			'Dump batch'
		]);
		await user.click(screen.getByRole('button', { name: 'Package' }));
		const form = screen.getByTestId('transition-form');
		expect(form).toHaveAttribute('action', '?/transition');
		expect(within(form).getByLabelText('Date')).toHaveValue('2026-12-25');
		expect(within(form).getByLabelText('Date')).toHaveAttribute('max', '2026-12-25');
		expect(within(form).queryByLabelText('Rack into')).not.toBeInTheDocument();
		expect(form.querySelector('input[name="to"]')).toHaveValue('packaged');
	});

	it('lists other vessels for racking, marking busy ones', async () => {
		const user = userEvent.setup();
		render(TransitionPanel, {
			allowed: ['conditioning'],
			today: '2026-12-25',
			currentVesselId: 'v1',
			vessels
		});
		await user.click(screen.getByRole('button', { name: 'Move to conditioning' }));
		const options = within(screen.getByLabelText('Rack into')).getAllByRole('option');
		expect(options.map((o) => o.textContent)).toEqual([
			'Stay in this vessel',
			'Glass carboy (23 L)',
			'Keg (19 L) · busy until 2027-01-02'
		]);
	});

	it('asks what went wrong before dumping', async () => {
		const user = userEvent.setup();
		render(TransitionPanel, { allowed: ['dumped'], today: '2026-12-25', currentVesselId: 'v1' });
		await user.click(screen.getByRole('button', { name: 'Dump batch' }));
		expect(screen.getByLabelText('What went wrong?')).toBeRequired();
	});

	it('reopens the failed step with its errors', () => {
		render(TransitionPanel, {
			allowed: ['packaged', 'dumped'],
			today: '2026-12-25',
			currentVesselId: 'v1',
			failedTo: 'packaged',
			message: 'Log a final gravity reading before packaging.',
			errors: { on: 'That date is in the future.' }
		});
		expect(screen.getByRole('alert')).toHaveTextContent('final gravity');
		expect(screen.getByText('That date is in the future.')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Package', expanded: true })).toBeInTheDocument();
	});

	it('says when a batch is finished', () => {
		render(TransitionPanel, { allowed: [], today: '2026-12-25', currentVesselId: 'v1' });
		expect(screen.getByText('This batch is finished.')).toBeInTheDocument();
	});
});
