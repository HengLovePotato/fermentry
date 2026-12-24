import { render, screen } from '@testing-library/svelte';
import KindTag from '#lib/components/KindTag.svelte';
import ProgressMeter from '#lib/components/ProgressMeter.svelte';
import ReadinessNote from '#lib/components/ReadinessNote.svelte';
import StatusBadge from '#lib/components/StatusBadge.svelte';

describe('small display components', () => {
	it('labels every status', () => {
		const { container } = render(StatusBadge, { status: 'conditioning' });
		expect(screen.getByText('Conditioning')).toBeInTheDocument();
		expect(container.querySelector('[data-status="conditioning"]')).toHaveClass(
			'text-conditioning'
		);
	});

	it('shows a short kind with the full label as a tooltip', () => {
		render(KindTag, { kind: 'vegetables' });
		expect(screen.getByText('Vegetables')).toHaveAttribute(
			'title',
			'Vegetables (kraut, kimchi, pickles)'
		);
	});

	it('clamps the progress bar and exposes its value', () => {
		render(ProgressMeter, { value: 130, label: 'To target FG' });
		const bar = screen.getByRole('progressbar', { name: 'To target FG' });
		expect(bar).toHaveAttribute('aria-valuenow', '130');
		expect(screen.getByText('100%')).toBeInTheDocument();
	});

	it('shows a dash without a value', () => {
		render(ProgressMeter, { value: null });
		expect(screen.getByText('–')).toBeInTheDocument();
		expect(screen.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow');
	});

	it('tints readiness by meaning', () => {
		const { rerender, container } = render(ReadinessNote, {
			readiness: 'stable',
			message: 'Gravity has held steady: ready to package.'
		});
		const note = () => container.querySelector('[data-readiness]')!;
		expect(note()).toHaveClass('text-ok');
		rerender({ readiness: 'stable', message: 'Gravity is steady but high. It may be stuck.' });
		expect(note()).toHaveClass('text-warn');
		rerender({ readiness: 'no_readings', message: 'No readings yet.' });
		expect(note()).toHaveClass('text-muted');
	});
});
