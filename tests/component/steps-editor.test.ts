import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import StepsEditor from '#lib/components/StepsEditor.svelte';

describe('StepsEditor', () => {
	it('adds rows a day after the last and renumbers names on removal', async () => {
		const user = userEvent.setup();
		render(StepsEditor, { initial: [{ dayOffset: 3, title: 'Dry hop' }] });
		await user.click(screen.getByRole('button', { name: '+ Add step' }));
		await user.click(screen.getByRole('button', { name: '+ Add step' }));
		const days = screen.getAllByLabelText('Day') as HTMLInputElement[];
		expect(days.map((d) => d.value)).toEqual(['3', '4', '5']);
		await user.click(screen.getByRole('button', { name: 'Remove step 1' }));
		expect(screen.getAllByTestId('step-row')).toHaveLength(2);
		expect(screen.getAllByLabelText('Step').map((el) => el.getAttribute('name'))).toEqual([
			'steps.0.title',
			'steps.1.title'
		]);
	});

	it('starts on day 0 when empty', async () => {
		const user = userEvent.setup();
		render(StepsEditor);
		await user.click(screen.getByRole('button', { name: '+ Add step' }));
		expect(screen.getByLabelText('Day')).toHaveValue(0);
	});

	it('shows server errors on the right row', () => {
		render(StepsEditor, {
			initial: [
				{ dayOffset: 0, title: 'Pitch' },
				{ dayOffset: 400, title: '' }
			],
			errors: {
				'steps.1.dayOffset': 'Day must be at most 365.',
				'steps.1.title': 'Describe the step.'
			}
		});
		const days = screen.getAllByLabelText('Day');
		expect(days[0]).not.toHaveAttribute('aria-invalid');
		expect(days[1]).toHaveAttribute('aria-invalid', 'true');
		expect(screen.getByText('Day must be at most 365.')).toBeInTheDocument();
		expect(screen.getByText('Describe the step.')).toBeInTheDocument();
	});
});
