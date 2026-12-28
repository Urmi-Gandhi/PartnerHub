import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';

describe('React testing setup', () => {
  it('should render a React component', () => {
    render(<h1>PartnerHub</h1>);

    expect(
      screen.getByRole('heading', {
        name: 'PartnerHub',
      }),
    ).toBeInTheDocument();
  });
});
