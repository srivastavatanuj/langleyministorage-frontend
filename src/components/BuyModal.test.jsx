import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import BuyModal from './BuyModal';
import { sendBooking } from '../config/bookingService';

jest.mock('../config/bookingService', () => ({ sendBooking: jest.fn() }));

// 10' × 10': minimum $235 (1 month), standard $280 (12 months).
const tomorrow = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const selectSize = () => fireEvent.click(screen.getByRole('button', { name: /10' × 10'/ }));
const setRate = (value) => fireEvent.change(screen.getByLabelText('Your monthly rate'), { target: { value: String(value) } });

beforeEach(() => {
  window.sessionStorage.clear();
  global.fetch = jest.fn(() => Promise.reject(new Error('no network calls expected')));
  sendBooking.mockReset();
});

test('renders nothing when closed, and Escape closes it when open', () => {
  const onClose = jest.fn();
  const { rerender } = render(<BuyModal open={false} onClose={onClose} />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  rerender(<BuyModal open onClose={onClose} />);
  expect(screen.getByRole('button', { name: /10' × 10'/ })).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(1);
});

test('the scale labels come from the options file and nothing is fetched', () => {
  render(<BuyModal open onClose={() => {}} />);
  expect(screen.getByText('Standard rate ($155/mo)')).toBeInTheDocument();
  expect(global.fetch).not.toHaveBeenCalled();
});

test('the rate sets the months: the minimum is 1 month and the standard rate is 12', () => {
  render(<BuyModal open onClose={() => {}} />);
  selectSize();
  expect(screen.getByText('12 months', { selector: '.bm-term-months' })).toBeInTheDocument();
  setRate(235);
  expect(screen.getByText('1 month', { selector: '.bm-term-months' })).toBeInTheDocument();
  setRate(257);
  expect(screen.getByText('6 months', { selector: '.bm-term-months' })).toBeInTheDocument();
});

test('a rate below the range is unavailable and cannot continue', () => {
  const { container } = render(<BuyModal open onClose={() => {}} />);
  selectSize();
  setRate(200);
  expect(screen.getByText('Offer too low.', { exact: false })).toBeInTheDocument();
  fireEvent.change(container.querySelector('input[type="date"]'), { target: { value: tomorrow() } });
  expect(screen.getByRole('button', { name: /continue with this rate/i })).toBeDisabled();
});

test('the details step sends the booking, and shows the placeholder message until it is connected', async () => {
  sendBooking.mockRejectedValueOnce(new Error('Online booking is not connected yet.'));
  const { container } = render(<BuyModal open onClose={() => {}} />);
  selectSize();
  setRate(257);
  fireEvent.change(container.querySelector('input[type="date"]'), { target: { value: tomorrow() } });
  fireEvent.click(screen.getByRole('button', { name: /continue with this rate/i }));

  const reserve = screen.getByRole('button', { name: 'Reserve this unit' });
  expect(reserve).toBeDisabled();
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Ana Test' } });
  fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: 'ana@example.com' } });
  fireEvent.change(screen.getByLabelText(/^phone/i), { target: { value: '604-555-0100' } });
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(reserve);

  expect(await screen.findByRole('alert')).toHaveTextContent(/not connected yet/);
  expect(sendBooking).toHaveBeenCalledWith(expect.objectContaining({ unit: '10x10', bid: 257, consent: true, name: 'Ana Test' }));
});

test('a successful booking shows the confirmation', async () => {
  sendBooking.mockResolvedValueOnce({});
  const { container } = render(<BuyModal open onClose={() => {}} />);
  selectSize();
  setRate(280);
  fireEvent.change(container.querySelector('input[type="date"]'), { target: { value: tomorrow() } });
  fireEvent.click(screen.getByRole('button', { name: /continue with this rate/i }));
  fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Ana Test' } });
  fireEvent.change(screen.getByLabelText(/^email/i), { target: { value: 'ana@example.com' } });
  fireEvent.change(screen.getByLabelText(/^phone/i), { target: { value: '604-555-0100' } });
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: 'Reserve this unit' }));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/Thanks, Ana/));
});
