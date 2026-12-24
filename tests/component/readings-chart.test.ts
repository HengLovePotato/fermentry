import { render, screen } from '@testing-library/svelte';
import ReadingsChart from '#lib/components/ReadingsChart.svelte';

const readings = [
	{ takenAt: '2026-12-01T09:00:00Z', gravity: 1.052, ph: null },
	{ takenAt: '2026-12-03T09:00:00Z', gravity: 1.03, ph: null },
	{ takenAt: '2026-12-02T09:00:00Z', gravity: null, ph: 4.1 },
	{ takenAt: '2026-12-06T09:00:00Z', gravity: 1.012, ph: 3.9 }
];

describe('ReadingsChart', () => {
	it('plots gravity readings with a target line and a summary label', () => {
		render(ReadingsChart, { readings, goal: 1.01, startedAt: '2026-12-01T00:00:00Z' });
		const chart = screen.getByRole('img');
		expect(chart).toHaveAccessibleName('Gravity from 1.052 to 1.012 over 6 days, target 1.010.');
		expect(screen.getAllByTestId('point')).toHaveLength(3);
		expect(screen.getByTestId('target-line')).toBeInTheDocument();
		expect(screen.getByText('Target 1.010')).toBeInTheDocument();
		expect(screen.getByText('Day 0')).toBeInTheDocument();
	});

	it('plots pH instead when asked', () => {
		render(ReadingsChart, { readings, mode: 'ph', goal: null });
		expect(screen.getAllByTestId('point')).toHaveLength(2);
		expect(screen.queryByTestId('target-line')).not.toBeInTheDocument();
		expect(screen.getByRole('img')).toHaveAccessibleName('pH from 4.10 to 3.90 over 4 days.');
	});

	it('says so when there is nothing to plot', () => {
		render(ReadingsChart, {
			readings: [{ takenAt: '2026-12-01T09:00:00Z', gravity: null, ph: 4 }]
		});
		expect(screen.getByText('No gravity readings to chart yet.')).toBeInTheDocument();
		expect(screen.queryByRole('img')).not.toBeInTheDocument();
	});
});

describe('ReadingsChart with readings logged in the same minute', () => {
	it('draws both points', () => {
		render(ReadingsChart, {
			readings: [
				{ takenAt: '2026-12-01T09:00:00Z', gravity: 1.05, ph: null },
				{ takenAt: '2026-12-01T09:00:00Z', gravity: 1.049, ph: null }
			]
		});
		expect(screen.getAllByTestId('point')).toHaveLength(2);
	});
});
