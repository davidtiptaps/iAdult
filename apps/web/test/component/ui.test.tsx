import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { addTypeFor, BottomBar, ConfirmSheet, ProgressBar, Tabs, Toggle } from '../../src/components/ui';

afterEach(cleanup);

describe('ui components', () => {
  it('Toggle is a labelled switch that reports changes', async () => {
    const onChange = vi.fn();
    render(<Toggle checked={false} onChange={onChange} label="Oil change reminder" />);
    const sw = screen.getByRole('switch', { name: 'Oil change reminder' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    await userEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('Tabs marks the selected tab', async () => {
    const onChange = vi.fn();
    render(<Tabs label="Categories" tabs={['All', 'Car']} value="All" onChange={onChange} />);
    expect(screen.getByRole('tab', { name: 'All' })).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(screen.getByRole('tab', { name: 'Car' }));
    expect(onChange).toHaveBeenCalledWith('Car');
  });

  it('ProgressBar clamps to 0..100', () => {
    render(<ProgressBar value={2} label="p" />);
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });

  it('BottomBar has Today, Home, Add, Search, Docs', () => {
    render(<MemoryRouter><BottomBar /></MemoryRouter>);
    for (const n of ['Today', 'Home', 'Add', 'Search', 'Docs']) {
      expect(screen.getByRole('link', { name: n })).toBeInTheDocument();
    }
  });
  it('the + preselects the section type', () => {
    expect(addTypeFor('/chores')).toBe('chore');
    expect(addTypeFor('/checklists')).toBe('template');
    expect(addTypeFor('/things')).toBe('thing');
    expect(addTypeFor('/items/bill')).toBe('bill');
    expect(addTypeFor('/home')).toBeNull();
    render(<MemoryRouter initialEntries={['/chores']}><BottomBar /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Add' })).toHaveAttribute('href', '/add?type=chore');
    expect(screen.getByRole('link', { name: 'Home' })).toHaveClass('text-accent');
  });
  it('ConfirmSheet asks first, then confirms or cancels', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const { rerender } = render(<ConfirmSheet open={false} title="Delete it?" onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.queryByText('Delete it?')).toBeNull();
    rerender(<ConfirmSheet open title="Delete it?" confirmLabel="Delete thing" onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.getByText('Delete it?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Keep it' }));
    expect(onCancel).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Delete thing' }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});
