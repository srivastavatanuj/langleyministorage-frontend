// Run with: node --test netlify/functions/lib/pricing.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { quote, validateBooking, todayInFacilityTZ, MOVE_IN_DAYS } = require('./pricing');

test('bands: standard, red, green, orange', () => {
  assert.equal(quote('10x10', 280).status, 'standard');
  assert.equal(quote('10x10', 200).status, 'red');
  assert.deepEqual(quote('10x10', 270).promoOptions, [3, 4, 5, 6]);
  assert.deepEqual(quote('10x10', 240).promoOptions, [3]);
  assert.equal(quote('99x99', 100), null);
});

function goodInput(overrides = {}) {
  const d = new Date(`${todayInFacilityTZ()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 5);
  return {
    unit: '10x10', bid: 270, promoMonths: 4, moveInDate: d.toISOString().slice(0, 10),
    name: 'Test Customer', email: 'test@example.com', phone: '604-555-0100', notes: '', consent: true,
    ...overrides,
  };
}

test('a valid booking passes', () => {
  assert.deepEqual(validateBooking(goodInput()).errors, []);
});

test('bid below floor, wrong term, missing consent and bad contact are rejected', () => {
  assert.match(validateBooking(goodInput({ bid: 100 })).errors[0], /below our lowest/);
  assert.match(validateBooking(goodInput({ bid: 240, promoMonths: 6 })).errors[0], /introductory term/);
  assert.equal(validateBooking(goodInput({ consent: false, name: '', email: 'bad', phone: '12' })).errors.length, 4);
});

test('move-in outside the booking window is rejected', () => {
  assert.match(validateBooking(goodInput({ moveInDate: '2099-01-01' })).errors.join(' '), new RegExp(`${MOVE_IN_DAYS} days`));
});

test('HTML is stripped from free text', () => {
  const { data } = validateBooking(goodInput({ name: '<b>Bob</b>', notes: '<script>x</script>hi' }));
  assert.equal(data.name, 'Bob');
  assert.equal(data.notes, 'xhi');
});
