// One Netlify Function serving /api/units, /api/quote and /api/booking.
// Environment variables (set in Netlify):
//   RESEND_API_KEY  API key from resend.com
//   OWNER_EMAIL     where booking requests are delivered
//   FROM_EMAIL      sender on a domain verified in Resend

const { publicUnits, quote, validateBooking } = require('./lib/pricing');

const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body),
});

function parseBody(event) {
  try {
    return event.body ? JSON.parse(event.body) : {};
  } catch {
    return null;
  }
}

async function sendOwnerEmail({ unit, quote: q, promoMonths, name, email, phone, notes, moveIn }) {
  const term = promoMonths
    ? `${promoMonths} months introductory, then ${unit.regular} per month`
    : 'standard rate, no introductory term';
  const text = [
    'A customer submitted a Buy Storage request.',
    '',
    'Customer',
    `  Name:    ${name}`,
    `  Email:   ${email}`,
    `  Phone:   ${phone}`,
    '',
    'Storage',
    `  Unit:    ${unit.label} (${unit.description})`,
    `  Move-in: ${moveIn}`,
    `  Notes:   ${notes || '(none)'}`,
    '',
    'Pricing',
    `  Offer accepted:  $${q.rate} per month`,
    `  Standard rate:   $${unit.regular} per month`,
    `  Term:            ${term}`,
    `  Reserve floor:   $${unit.floor} per month (internal, do not share)`,
    `  Status:          ${q.status}`,
  ].join('\n');

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: process.env.FROM_EMAIL,
      to: [process.env.OWNER_EMAIL],
      reply_to: email,
      subject: `Buy storage request: ${unit.label} at $${q.rate}/mo from ${name}`,
      text,
    }),
  });
  if (!res.ok) throw new Error(`email provider returned ${res.status}`);
}

exports.handler = async (event) => {
  const route = event.path.split('/').pop();

  if (route === 'units' && event.httpMethod === 'GET') return json(200, publicUnits());

  if (route === 'quote' && event.httpMethod === 'POST') {
    const body = parseBody(event);
    if (!body) return json(400, { message: 'Invalid request.' });
    const bid = Number(body.bid);
    if (!(bid > 0 && bid <= 10000)) return json(400, { message: 'Enter a valid monthly offer.' });
    const q = quote(body.unit, bid);
    if (!q) return json(400, { message: 'Unknown storage unit.' });
    return json(200, q);
  }

  if (route === 'booking' && event.httpMethod === 'POST') {
    const body = parseBody(event);
    if (!body) return json(400, { message: 'Invalid request.' });
    // Honeypot: people never fill this field. Pretend success and send nothing.
    if (body.website) return json(201, { ok: true });

    const { errors, data } = validateBooking(body);
    if (errors.length) return json(400, { message: errors[0] });

    if (!process.env.RESEND_API_KEY || !process.env.OWNER_EMAIL || !process.env.FROM_EMAIL) {
      console.error('Booking email is not configured');
      return json(500, { message: 'Online booking is temporarily unavailable. Please call the office.' });
    }
    try {
      await sendOwnerEmail({ ...data });
    } catch (err) {
      console.error(err);
      return json(500, { message: 'We could not send your request. Please call the office.' });
    }
    return json(201, { ok: true });
  }

  return json(404, { message: 'Not found.' });
};
