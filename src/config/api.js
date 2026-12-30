// Base path for the booking API. In production this is the Netlify Function at /api.
// Override with REACT_APP_API_BASE to point at another server.
export const API_BASE = (process.env.REACT_APP_API_BASE || '/api').replace(/\/$/, '');

export const DEFAULT_BID_SHARE = 0.85; // starting offer, as a share of the standard rate
export const MIN_BID_SHARE = 0.6; // slider floor, as a share of the standard rate
export const MAX_MOVE_IN_DAYS = 60;
