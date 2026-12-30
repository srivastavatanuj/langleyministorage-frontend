// Rate-to-months rule, computed in the browser from the storage options.
//
// The range for each size runs from its minimum rate (1 month) up to its standard rate (12 months).
// Months are a straight line between them, rounded to a whole month.
// Example with a range of $50 to $100: $50 -> 1 month, $70 -> 5 months, $100 -> 12 months.

import { MONTH_RANGE, STORAGE_OPTIONS } from './storageOptions';

export function monthsForRate(unitId, rate) {
  const { min, max } = STORAGE_OPTIONS[unitId].priceRange;
  const r = Math.min(Math.round(Number(rate)), STORAGE_OPTIONS[unitId].standardRate);
  if (!(r >= min)) return null;
  const months = Math.round(MONTH_RANGE.min + ((r - min) / (max - min)) * (MONTH_RANGE.max - MONTH_RANGE.min));
  return Math.min(MONTH_RANGE.max, Math.max(MONTH_RANGE.min, months));
}

/** Result for one monthly rate. status is 'lock' or 'unavailable' (below the range). */
export function quoteRate(unitId, rate) {
  const option = STORAGE_OPTIONS[unitId];
  const offer = Math.round(Number(rate));
  const shown = Math.min(offer, option.standardRate);
  const months = monthsForRate(unitId, shown);
  if (months === null) {
    return { status: 'unavailable', rate: offer, regular: option.standardRate, minRate: option.priceRange.min };
  }
  return {
    status: 'lock',
    rate: shown,
    regular: option.standardRate,
    minRate: option.priceRange.min,
    term: months,
    savings: option.standardRate - shown,
  };
}
