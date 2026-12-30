// Storage types shown in the Check storage popup.
//
// Prices are monthly rates in dollars.
//   standardRate: the regular rate. A rate at or above it is locked at the standard rate.
//   priceRange:   the rate range the customer can choose from, from `min` up to the standard rate.
//                 The months map onto this range in a straight line:
//                 min -> 1 month, standard -> 12 months.
//                 Example with a range of $50 to $100: $50 -> 1 month, $70 -> 5 months, $100 -> 12 months.
//
// The reserve floors are NOT listed here. They live only on the server.

export const MIN_MONTHS = 1;
export const MAX_MONTHS = 12;

export const MONTH_RANGE = { min: MIN_MONTHS, max: MAX_MONTHS };

export const STORAGE_OPTIONS = {
  '5x10': {
    label: "5' × 10'",
    description: 'Walk-in closet or a small apartment',
    standardRate: 155,
    priceRange: { min: 135, max: 155 },
  },
  '6x10': {
    label: "6' × 10'",
    description: 'Small room of furniture or a one-bedroom',
    standardRate: 170,
    priceRange: { min: 145, max: 170 },
  },
  '10x10': {
    label: "10' × 10'",
    description: 'A bedroom plus the shed',
    standardRate: 280,
    priceRange: { min: 235, max: 280 },
  },
  '10x20': {
    label: "10' × 20'",
    description: 'About six rooms of furniture, or a car, RV or boat',
    standardRate: 490,
    priceRange: { min: 340, max: 490 },
  },
};

// Move-in dates may be at most this many days ahead.
export const MAX_MOVE_IN_DAYS = 60;
