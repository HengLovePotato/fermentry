import { render, screen } from '@testing-library/svelte';
import VesselBoard from '#lib/components/VesselBoard.svelte';

const rows = [
	{
		vessel: { id: 'v1', name: 'Fermzilla', capacityLiters: 27 },
		bars: [
			{
				batchId: 'b1',
				name: 'IPA #4',
				status: 'fermenting' as const,
				from: '2026-12-01',
				until: '2026-12-15'
			},
			{
				batchId: 'b2',
				name: 'IPA #5',
				status: 'planned' as const,
				from: '2026-12-22',
				until: '2027-01-12'
			}
		]
	},
	{
		vessel: { id: 'v2', name: 'Blue bucket', capacityLiters: 30 },
		bars: [
			{
				batchId: 'b3',
				name: 'Melomel',
				status: 'fermenting' as const,
				from: '2026-11-20',
				until: '2026-12-11',
				overrun: true
			}
		]
	}
];

describe('VesselBoard', () => {
	it('draws one row per vessel and positions bars inside the window', () => {
		render(VesselBoard, { from: '2026-12-01', to: '2026-12-29', today: '2026-12-10', rows });
		expect(screen.getAllByTestId('board-row')).toHaveLength(2);
		const bars = screen.getAllByTestId('board-bar');
		expect(bars.map((b) => b.textContent?.trim())).toEqual(['IPA #4', 'IPA #5', 'Melomel']);
		expect(bars[0]).toHaveStyle({ left: '0%', width: 'max(50%, 6px)' });
		expect(bars[1]).toHaveStyle({ left: '75%', width: 'max(25%, 6px)' });
		// Starts before the window: clipped to the left edge.
		expect(bars[2]).toHaveStyle({ left: '0%' });
		expect(bars[2]).toHaveAttribute('data-overrun', 'true');
		expect(bars[2]).toHaveAttribute('title', expect.stringContaining('past its expected end'));
		expect(bars[0]).toHaveAttribute('href', '/batches/b1');
		expect(screen.getAllByTitle('Today')[0]).toHaveStyle({ left: `${(9 / 28) * 100}%` });
	});

	it('explains an empty board', () => {
		render(VesselBoard, { from: '2026-12-01', to: '2026-12-29', today: '2026-12-10', rows: [] });
		expect(screen.getByText('No vessels yet.')).toBeInTheDocument();
	});
});
