import { fireEvent, render, screen, cleanup } from '@testing-library/react';
import { Storage } from '../pages/Storage';

jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...rest }) => <a href={to} {...rest}>{children}</a>,
}), { virtual: true });
Element.prototype.scrollTo = () => {};

beforeEach(() => window.sessionStorage.clear());

test('reopening the popup keeps the chosen size and rate', () => {
  render(<Storage />);
  fireEvent.click(screen.getByRole('button', { name: 'Check storage' }));
  fireEvent.click(screen.getByRole('button', { name: /10' × 10'/ }));
  fireEvent.change(screen.getByLabelText('Your monthly rate'), { target: { value: '257' } });
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  fireEvent.click(screen.getByRole('button', { name: 'Check storage' }));
  expect(screen.getByLabelText('Your monthly rate')).toHaveValue('257');
});

test('a draft survives a full remount of the page', () => {
  const first = render(<Storage />);
  fireEvent.click(screen.getByRole('button', { name: 'Check storage' }));
  fireEvent.click(screen.getByRole('button', { name: /10' × 10'/ }));
  fireEvent.change(screen.getByLabelText('Your monthly rate'), { target: { value: '257' } });
  first.unmount();
  cleanup();
  render(<Storage />);
  fireEvent.click(screen.getByRole('button', { name: 'Check storage' }));
  expect(screen.getByLabelText('Your monthly rate')).toHaveValue('257');
  expect(screen.getByRole('button', { name: /10' × 10'/ })).toHaveAttribute('aria-pressed', 'true');
});
