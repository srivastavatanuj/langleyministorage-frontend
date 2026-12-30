import { fireEvent, render, screen } from '@testing-library/react';
import { Storage } from './pages/Storage';

// react-router-dom v7 is ESM-only, so Jest can't load it. The page only uses Link.
jest.mock('react-router-dom', () => ({
  // eslint-disable-next-line react/prop-types
  Link: ({ to, children, ...rest }) => <a href={to} {...rest}>{children}</a>,
}), { virtual: true });

jest.mock('./config/api', () => ({
  API_BASE: '/api', DEFAULT_BID_SHARE: 0.85, MIN_BID_SHARE: 0.6, MAX_MOVE_IN_DAYS: 60,
}));

// jsdom doesn't implement scrolling; the carousel calls it on mount.
Element.prototype.scrollTo = () => {};

test('the Buy storage button on the storage page opens the booking dialog', async () => {
  global.fetch = jest.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve([]) }));
  render(<Storage />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Buy storage' }));
  expect(await screen.findByRole('dialog')).toBeInTheDocument();
});
