import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import BuyModal from './BuyModal';

jest.mock('../config/api', () => ({
  API_BASE: '/api', DEFAULT_BID_SHARE: 0.85, MIN_BID_SHARE: 0.6, MAX_MOVE_IN_DAYS: 60,
}));

const UNIT = { id: '10x10', label: "10' × 10'", description: 'A bedroom plus the shed', regular: 280, maxPromo: 6 };
const json = (data, ok = true) => Promise.resolve({ ok, json: () => Promise.resolve(data) });

beforeEach(() => {
  global.fetch = jest.fn((url, opts) => {
    if (url.endsWith('/units')) return json([UNIT]);
    if (url.endsWith('/quote')) {
      const { bid } = JSON.parse(opts.body);
      if (bid < 225) return json({ status: 'red', rate: 225, regular: 280, promoOptions: [] });
      if (bid >= 252.5) return json({ status: 'green', rate: bid, regular: 280, promoOptions: [3, 4, 5, 6] });
      return json({ status: 'orange', rate: bid, regular: 280, promoOptions: [3] });
    }
    return Promise.reject(new Error(`unexpected ${url}`));
  });
});
afterEach(() => jest.resetAllMocks());

test('renders nothing when closed', () => {
  const { container } = render(<BuyModal open={false} onClose={() => {}} />);
  expect(container).toBeEmptyDOMElement();
});

test('opens with size cards, and Escape or the close button calls onClose', async () => {
  const onClose = jest.fn();
  render(<BuyModal open onClose={onClose} />);
  expect(await screen.findByRole('button', { name: /10' × 10'/ })).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(onClose).toHaveBeenCalledTimes(2);
});

test('full flow: offer, lock rate, details, and submit posts the booking', async () => {
  const { container } = render(<BuyModal open onClose={() => {}} />);
  fireEvent.click(await screen.findByRole('button', { name: /10' × 10'/ }));
  fireEvent.change(await screen.findByLabelText('Your monthly offer'), { target: { value: '270' } });
  await screen.findByText(/Strong offer\./, { selector: 'strong' });

  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  fireEvent.change(container.querySelector('input[type="date"]'), { target: { value: tomorrow } });
  const cont = screen.getByRole('button', { name: /continue with this rate/i });
  await waitFor(() => expect(cont).toBeEnabled());
  fireEvent.click(cont);

  const send = screen.getByRole('button', { name: /send request/i });
  expect(send).toBeDisabled();
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Ana Test' } });
  fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: 'ana@example.com' } });
  fireEvent.change(screen.getByLabelText(/^phone/i), { target: { value: '604-555-0100' } });
  fireEvent.click(screen.getByRole('checkbox'));
  expect(send).toBeEnabled();

  global.fetch.mockImplementation((url) => (url.endsWith('/booking') ? json({ ok: true }) : Promise.reject(new Error())));
  fireEvent.click(send);
  expect(await screen.findByRole('status')).toHaveTextContent(/Thanks, Ana/);

  const call = global.fetch.mock.calls.find(([url]) => url.endsWith('/booking'));
  expect(JSON.parse(call[1].body)).toMatchObject({ unit: '10x10', bid: 270, promoMonths: 6, consent: true, name: 'Ana Test' });
});
