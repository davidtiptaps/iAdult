import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AssigneePicker, RepeatPicker, VisibilitySheet } from '../../src/components/Pickers';
import type { Person } from '../../src/lib/types';

const person = (id: string, name: string): Person => ({
  id,
  name,
  initials: name.slice(0, 2).toUpperCase(),
  color: '#4f46e5',
  role: 'adult',
  status: 'active',
  lastSeenAt: null,
});
const people = [person('me', 'Me'), person('sam', 'Sam'), person('tess', 'Tess')];

afterEach(cleanup);

describe('VisibilitySheet', () => {
  it('offers Household, Only me and Choose people, and returns the choice', async () => {
    const onChange = vi.fn();
    const onClose = vi.fn();
    render(
      <VisibilitySheet value={{ visibility: 'household', sharedWith: [] }} people={people} meId="me" onChange={onChange} onClose={onClose} />,
    );
    await userEvent.click(screen.getByLabelText(/Only me/));
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onChange).toHaveBeenCalledWith({ visibility: 'private', sharedWith: [] });
    expect(onClose).toHaveBeenCalled();
  });

  it('lists other people (not me) when choosing people', async () => {
    const onChange = vi.fn();
    render(
      <VisibilitySheet value={{ visibility: 'shared', sharedWith: [] }} people={people} meId="me" onChange={onChange} onClose={() => undefined} />,
    );
    expect(screen.queryByLabelText('Me')).toBeNull();
    await userEvent.click(screen.getByLabelText(/Sam/));
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onChange).toHaveBeenCalledWith({ visibility: 'shared', sharedWith: [{ userId: 'sam', level: 'view' }] });
  });
});

describe('AssigneePicker', () => {
  it('assigns one person and turns on a weekly rotation of at least two', async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <AssigneePicker value={{ assigneeId: null, watcherIds: [], rotation: null }} people={people} onChange={onChange} />,
    );
    await userEvent.selectOptions(screen.getByLabelText('Assignee'), 'sam');
    expect(onChange).toHaveBeenLastCalledWith({ assigneeId: 'sam', watcherIds: [], rotation: null });
    await userEvent.click(screen.getByLabelText(/Alternate weekly/));
    expect(onChange).toHaveBeenLastCalledWith({ assigneeId: null, watcherIds: [], rotation: { userIds: ['me', 'sam'] } });
    rerender(
      <AssigneePicker value={{ assigneeId: null, watcherIds: [], rotation: { userIds: ['me', 'sam'] } }} people={people} onChange={onChange} />,
    );
    expect(screen.getByLabelText('Assignee')).toBeDisabled();
    // Cannot drop below two people.
    await userEvent.click(within_rotation('Sam'));
    expect(onChange).toHaveBeenLastCalledWith({ assigneeId: null, watcherIds: [], rotation: { userIds: ['me', 'sam'] } });
  });
});

function within_rotation(name: string) {
  const list = screen.getByRole('list', { name: 'Rotation' });
  return Array.from(list.querySelectorAll('label')).find((l) => l.textContent?.includes(name))!.querySelector('input')!;
}

describe('RepeatPicker', () => {
  it('offers repeat choices and returns the chosen rule', async () => {
    const onChange = vi.fn();
    render(<RepeatPicker value={null} onChange={onChange} />);
    await userEvent.selectOptions(screen.getByLabelText('Repeat'), 'Every month');
    expect(onChange).toHaveBeenCalledWith({ unit: 'months', n: 1 });
    cleanup();
    render(<RepeatPicker value={{ unit: 'months', n: 1 }} onChange={onChange} />);
    await userEvent.selectOptions(screen.getByLabelText('Repeat'), "Doesn't repeat");
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});
