import { render, screen } from '@testing-library/svelte';
import ReadingForm from '#lib/components/ReadingForm.svelte';
import TaskList from '#lib/components/TaskList.svelte';

const tasks = [
	{ id: 't1', dayOffset: 0, dueOn: '2026-12-16', title: 'Pitch', notes: null, done: true },
	{
		id: 't2',
		dayOffset: 5,
		dueOn: '2026-12-21',
		title: 'Dry hop',
		notes: '50 g Citra',
		done: false
	},
	{ id: 't3', dayOffset: 9, dueOn: '2026-12-25', title: 'Check gravity', notes: null, done: false },
	{ id: 't4', dayOffset: 18, dueOn: '2027-01-03', title: 'Cold crash', notes: null, done: false }
];

describe('TaskList', () => {
	it('marks done, overdue and due-today steps for a started batch', () => {
		render(TaskList, { tasks, today: '2026-12-25', started: true });
		expect(screen.getByRole('button', { name: 'Reopen: Pitch' })).toHaveAttribute(
			'aria-pressed',
			'true'
		);
		expect(screen.getByRole('button', { name: 'Done: Dry hop' })).toHaveAttribute(
			'aria-pressed',
			'false'
		);
		expect(screen.getByText('4 days ago')).toHaveClass('text-danger');
		expect(screen.getByText('(overdue by 4 days)')).toBeInTheDocument();
		expect(screen.getByText('today')).toHaveClass('text-amber');
		expect(screen.getByText('in 9 days')).toHaveClass('text-muted');
	});

	it('shows calendar dates before the batch starts and hides edits when finished', () => {
		render(TaskList, { tasks, today: '2026-12-10', started: false, editable: false });
		expect(screen.getByText('Mon 21 Dec')).toBeInTheDocument();
		expect(screen.queryByText(/overdue/)).not.toBeInTheDocument();
		expect(screen.queryByRole('button', { name: /Delete step/ })).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Done: Dry hop' })).toBeDisabled();
	});

	it('explains an empty schedule', () => {
		render(TaskList, { tasks: [], today: '2026-12-10', started: false });
		expect(screen.getByText(/No steps yet/)).toBeInTheDocument();
	});
});

describe('ReadingForm', () => {
	it('puts gravity first for sugar ferments and pH first for lacto ferments', () => {
		const { unmount } = render(ReadingForm, {
			tracksGravity: true,
			tracksPh: false,
			defaultTakenAt: '2026-12-25T08:30'
		});
		let labels = screen.getAllByRole('spinbutton').map((el) => el.getAttribute('name'));
		expect(labels).toEqual(['gravity', 'temperatureC', 'ph']);
		expect(screen.getByLabelText('Taken at')).toHaveValue('2026-12-25T08:30');
		unmount();
		render(ReadingForm, {
			tracksGravity: false,
			tracksPh: true,
			defaultTakenAt: '2026-12-25T08:30'
		});
		labels = screen.getAllByRole('spinbutton').map((el) => el.getAttribute('name'));
		expect(labels).toEqual(['ph', 'temperatureC', 'gravity']);
	});

	it('keeps values and shows errors after a failed post', () => {
		render(ReadingForm, {
			tracksGravity: true,
			tracksPh: false,
			defaultTakenAt: '2026-12-25T08:30',
			values: { gravity: '1.5', note: 'oops' },
			errors: { gravity: 'Gravity must be at most 1.2.' }
		});
		expect(screen.getByLabelText('Gravity (SG)')).toHaveValue(1.5);
		expect(screen.getByLabelText('Gravity (SG)')).toHaveAttribute('aria-invalid', 'true');
		expect(screen.getByText('Gravity must be at most 1.2.')).toBeInTheDocument();
		expect(screen.getByLabelText('Note')).toHaveValue('oops');
	});
});
