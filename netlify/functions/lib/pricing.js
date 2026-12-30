// Pricing rules. Runs only on the server (Netlify Functions), so reserve floors
// are never shipped to the browser.

const UNITS = {
  '5x10': { label: "5' × 10'", description: 'Walk-in closet or a small apartment', floor: 130, regular: 155, maxPromo: 4 },
  '6x10': { label: "6' × 10'", description: 'Small room of furniture or a one-bedroom', floor: 140, regular: 170, maxPromo: 4 },
  '10x10': { label: "10' × 10'", description: 'A bedroom plus the shed', floor: 225, regular: 280, maxPromo: 6 },
  '10x20': { label: "10' × 20'", description: 'About six rooms of furniture, or a car, RV or boat', floor: 325, regular: 490, maxPromo: 6 },
};

// A bid this far from the floor toward the standard rate (0 = floor, 1 = standard)
// qualifies for the full intro term. Lower negotiable bids get the shortest term.
const STRONG_POSITION = 0.5;
const SHORT_TERM = 3; // months
const MOVE_IN_DAYS = 60;
const FACILITY_TIMEZONE = 'America/Vancouver';

function publicUnits() {
  return Object.entries(UNITS).map(([id, u]) => ({
    id, label: u.label, description: u.description, regular: u.regular, maxPromo: u.maxPromo,
  }));
}

/** Judge one monthly offer. Returns null for an unknown unit. */
function quote(unitId, bid) {
  const u = UNITS[unitId];
  if (!u) return null;
  const offer = Math.round(Number(bid));
  const { floor, regular } = u;
  if (offer >= regular) return { status: 'standard', rate: regular, regular, promoOptions: [] };
  if (offer < floor) return { status: 'red', rate: floor, regular, promoOptions: [] };
  const strongAt = floor + STRONG_POSITION * (regular - floor);
  if (offer >= strongAt) {
    const options = [];
    for (let m = SHORT_TERM; m <= u.maxPromo; m += 1) options.push(m);
    return { status: 'green', rate: offer, regular, promoOptions: options };
  }
  return { status: 'orange', rate: offer, regular, promoOptions: [SHORT_TERM] };
}

function todayInFacilityTZ(now = new Date()) {
  return now.toLocaleDateString('en-CA', { timeZone: FACILITY_TIMEZONE });
}

function addDaysISO(iso, days) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function cleanLine(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/<[^>]*>/g, '').replace(/[\r\n\t<>]+/g, ' ').trim().slice(0, max);
}

function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  return value.replace(/<[^>]*>/g, '').trim().slice(0, max);
}

/** Check a booking against the same rules the browser showed. */
function validateBooking(input, now = new Date()) {
  const errors = [];
  const unitId = typeof input.unit === 'string' ? input.unit : '';
  const bid = Number(input.bid);
  const promoMonths = Number(input.promoMonths) || 0;
  const q = quote(unitId, bid);

  if (!q) errors.push('Unknown storage unit.');
  else if (q.status === 'red') errors.push('That offer is below our lowest available rate. Please use the rate shown.');
  else if (q.status === 'standard' && promoMonths !== 0) errors.push('Please choose the standard rate.');
  else if (q.status !== 'standard' && !q.promoOptions.includes(promoMonths)) {
    errors.push('Please choose an introductory term for this offer.');
  }

  const name = cleanLine(input.name, 100);
  const email = typeof input.email === 'string' ? input.email.trim().slice(0, 120) : '';
  const phone = cleanLine(input.phone, 30);
  const notes = cleanText(input.notes, 500);
  const moveIn = typeof input.moveInDate === 'string' ? input.moveInDate : '';

  if (input.consent !== true) errors.push('Please confirm the rate terms to continue.');
  if (!name) errors.push('Please enter your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Please enter a valid email address.');
  if ((phone.match(/\d/g) || []).length < 7) errors.push('Please enter a valid phone number.');

  const today = todayInFacilityTZ(now);
  const last = addDaysISO(today, MOVE_IN_DAYS);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(moveIn) || moveIn < today || moveIn > last) {
    errors.push(`Choose a move-in date within the next ${MOVE_IN_DAYS} days.`);
  }

  return {
    errors,
    data: { unit: UNITS[unitId], quote: q, promoMonths, name, email, phone, notes, moveIn },
  };
}

module.exports = { UNITS, publicUnits, quote, validateBooking, todayInFacilityTZ, MOVE_IN_DAYS, SHORT_TERM };
