import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { UpdateBanner } from '../../src/components/UpdateBanner';

describe('UpdateBanner', () => {
  it('shows nothing when no update is waiting', () => {
    render(<UpdateBanner />);
    expect(screen.queryByText('Update app')).toBeNull();
  });
});
