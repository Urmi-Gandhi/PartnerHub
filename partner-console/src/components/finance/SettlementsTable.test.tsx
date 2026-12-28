import { render, screen, within } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import SettlementsTable from './SettlementsTable';

const settlements = [
  {
    id: 'settlement-1',
    settlementDate: '2026-12-22',
    lenderType: 'Bank' as const,
    principalAmount: 800000,
    interestAmount: 80000,
    createdAt: '2026-12-23T01:00:00.000Z',
    updatedAt: '2026-12-23T01:00:00.000Z',
  },
  {
    id: 'settlement-2',
    settlementDate: '2026-12-22',
    lenderType: 'NBFC' as const,
    principalAmount: 200000,
    interestAmount: 20000,
    createdAt: '2026-12-23T01:00:00.000Z',
    updatedAt: '2026-12-23T01:00:00.000Z',
  },
];

describe('SettlementsTable', () => {
  it('should render the settlement history heading', () => {
    render(<SettlementsTable settlements={settlements} />);

    expect(
      screen.getByRole('heading', {
        name: 'Settlement history',
      }),
    ).toBeInTheDocument();
  });

  it('should display an empty state when no settlements exist', () => {
    render(<SettlementsTable settlements={[]} />);

    expect(screen.getByText('No settlements found for the selected date.')).toBeInTheDocument();

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('should render all table column headings', () => {
    render(<SettlementsTable settlements={settlements} />);

    const headings = ['Settlement date (UTC)', 'Lender', 'Principal', 'Interest', 'Total'];

    for (const heading of headings) {
      expect(screen.getByRole('columnheader', { name: heading })).toBeInTheDocument();
    }
  });

  it('should render one row for each settlement', () => {
    render(<SettlementsTable settlements={settlements} />);

    const rows = screen.getAllByRole('row');

    // One header row and two settlement rows.
    expect(rows).toHaveLength(3);
  });

  it('should display the settlement dates and lender names', () => {
    render(<SettlementsTable settlements={settlements} />);

    expect(screen.getAllByText('2026-12-22')).toHaveLength(2);
    expect(screen.getByText('Bank')).toBeInTheDocument();
    expect(screen.getByText('NBFC')).toBeInTheDocument();
  });

  it('should format Bank amounts and calculate the total', () => {
    render(<SettlementsTable settlements={settlements} />);

    const bankRow = screen.getByRole('row', {
      name: /\bBank\b/,
    });

    expect(within(bankRow).getByText('₹8,000.00')).toBeInTheDocument();

    expect(within(bankRow).getByText('₹800.00')).toBeInTheDocument();

    expect(within(bankRow).getByText('₹8,800.00')).toBeInTheDocument();
  });

  it('should format NBFC amounts and calculate the total', () => {
    render(<SettlementsTable settlements={settlements} />);

    const nbfcRow = screen.getByRole('row', {
      name: /NBFC/,
    });

    expect(within(nbfcRow).getByText('₹2,000.00')).toBeInTheDocument();

    expect(within(nbfcRow).getByText('₹200.00')).toBeInTheDocument();

    expect(within(nbfcRow).getByText('₹2,200.00')).toBeInTheDocument();
  });

  it('should display zero settlement amounts correctly', () => {
    render(
      <SettlementsTable
        settlements={[
          {
            ...settlements[0]!,
            principalAmount: 0,
            interestAmount: 0,
          },
        ]}
      />,
    );

    expect(screen.getAllByText('₹0.00')).toHaveLength(3);
  });

  it('should update the table when settlement data changes', () => {
    const { rerender } = render(<SettlementsTable settlements={settlements} />);

    expect(screen.getAllByRole('row')).toHaveLength(3);

    rerender(<SettlementsTable settlements={[]} />);

    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    expect(screen.getByText('No settlements found for the selected date.')).toBeInTheDocument();
  });
});
