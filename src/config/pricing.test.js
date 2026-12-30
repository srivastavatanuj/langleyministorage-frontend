import { monthsForRate, quoteRate } from './pricing';

test('the rate maps onto 1–12 months in a straight line on the 10 × 10 range ($235 to $280)', () => {
  expect(monthsForRate('10x10', 235)).toBe(1);
  expect(monthsForRate('10x10', 257)).toBe(6);
  expect(monthsForRate('10x10', 280)).toBe(12);
});

test('the same ratio on a $50–$100 range: 50 → 1, 70 → 5, 100 → 12', () => {
  const map = (amount) => Math.round(1 + ((amount - 50) / 50) * 11);
  expect(map(50)).toBe(1);
  expect(map(70)).toBe(5);
  expect(map(100)).toBe(12);
});

test('a rate below the range is unavailable; a rate in range locks with its months and saving', () => {
  expect(quoteRate('10x10', 200).status).toBe('unavailable');
  const q = quoteRate('10x10', 250);
  expect(q).toMatchObject({ status: 'lock', rate: 250, term: monthsForRate('10x10', 250), savings: 30 });
});

test('a rate above the standard rate locks at the standard rate for 12 months', () => {
  expect(quoteRate('10x10', 400)).toMatchObject({ status: 'lock', rate: 280, term: 12, savings: 0 });
});
