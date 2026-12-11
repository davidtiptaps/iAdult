import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TabBar } from '../src/components/TabBar';

describe('TabBar', () => {
  it('renders 5 labelled links and marks the active one', () => {
    render(
      <MemoryRouter initialEntries={['/items']}>
        <TabBar />
      </MemoryRouter>,
    );
    const links = screen.getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([
      'Today',
      'Items',
      'Add',
      'Search',
      'Settings',
    ]);
    expect(screen.getByRole('link', { name: 'Items' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Today' })).not.toHaveAttribute('aria-current');
  });
});
