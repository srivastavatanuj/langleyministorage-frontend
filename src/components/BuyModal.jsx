import React, { useEffect, useRef, useState } from 'react';
import { MAX_MOVE_IN_DAYS, MONTH_RANGE, STORAGE_OPTIONS } from '../config/storageOptions';
import { quoteRate } from '../config/pricing';
import { sendBooking } from '../config/bookingService';
import './BuyModal.css';

const UNITS = Object.keys(STORAGE_OPTIONS).map((id) => ({ id, ...STORAGE_OPTIONS[id] }));

// The draft is kept in sessionStorage, so a close, a remount or a page change doesn't lose it.
// It is cleared only after a booking is sent.
const DRAFT_KEY = 'langley-buy-storage-draft';
const EMPTY_FORM = { name: '', email: '', phone: '', notes: '', website: '' };

function loadDraft() {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_KEY);
    const d = raw ? JSON.parse(raw) : null;
    if (!d || !STORAGE_OPTIONS[d.unitId]) return null;
    return d;
  } catch {
    return null;
  }
}

const money = (n) => `$${Math.round(n).toLocaleString('en-CA')}`;
const isoDate = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const todayISO = () => isoDate(new Date());
const lastISO = () => {
  const d = new Date();
  d.setDate(d.getDate() + MAX_MOVE_IN_DAYS);
  return isoDate(d);
};
const dateOk = (v) => Boolean(v) && v >= todayISO() && v <= lastISO();
const monthsLabel = (m) => (m === 1 ? '1 month' : `${m} months`);

// Meter zone: too low below the range, orange while the stay is shorter than 12 months, green at 12.
function meterZone(quote) {
  if (!quote) return null;
  if (quote.status === 'unavailable') return 'red';
  return quote.term >= MONTH_RANGE.max ? 'green' : 'orange';
}
const ZONE_TEXT = {
  red: ['Offer too low', 'Raise your rate to get into the range.'],
  orange: ['Negotiable', 'Your rate is locked for the stay shown below.'],
  green: ['Strong offer', 'Locked for the full 12 months.'],
};

export default function BuyModal({ open, onClose }) {
  const [draft] = useState(loadDraft);
  const [unitId, setUnitId] = useState(draft?.unitId ?? UNITS[0].id);
  const [bid, setBid] = useState(draft?.bid ?? UNITS[0].standardRate);
  const [moveIn, setMoveIn] = useState(draft?.moveIn ?? '');
  const [step, setStep] = useState('offer'); // offer | details | done
  const [form, setForm] = useState({ ...EMPTY_FORM, ...(draft?.form || {}) });
  const [consent, setConsent] = useState(Boolean(draft?.consent));
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const scrollerRef = useRef(null);
  const closeRef = useRef(null);

  // Save every change, so the draft survives closing the popup.
  useEffect(() => {
    if (step === 'done') return;
    try {
      window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ unitId, bid, moveIn, form, consent }));
    } catch {
      // Storage can be full or blocked. The popup still works without the draft.
    }
  }, [unitId, bid, moveIn, form, consent, step]);

  const unit = UNITS.find((u) => u.id === unitId);
  const { min: lowest, max: top } = unit.priceRange;
  const clampBid = (v) => Math.min(top, Math.max(lowest, Math.round(v)));
  const bidPct = ((clampBid(bid) - lowest) / (top - lowest)) * 100;
  const quote = quoteRate(unitId, bid);
  const zone = meterZone(quote);
  const available = Boolean(quote && quote.status === 'lock');
  const canContinue = Boolean(available && dateOk(moveIn));
  const months = available ? quote.term : MONTH_RANGE.min;

  // Lock page scroll and close on Escape while open.
  useEffect(() => {
    if (!open) return undefined;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  function chooseUnit(id) {
    const next = UNITS.find((u) => u.id === id);
    setUnitId(id);
    setBid(next.standardRate);
    setStep('offer');
  }

  function scrollBy(dir) {
    scrollerRef.current?.scrollBy({ left: dir * 260, behavior: 'smooth' });
  }

  const cells = Array.from({ length: MONTH_RANGE.max }, (_, i) => i + 1);

  async function submit(event) {
    event.preventDefault();
    setSubmitting(true);
    setSubmitError('');
    try {
      await sendBooking({ unit: unitId, bid, moveInDate: moveIn, consent, ...form });
      window.sessionStorage.removeItem(DRAFT_KEY);
      setStep('done');
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bm-overlay" onClick={onClose}>
      <div className="bm-panel" role="dialog" aria-modal="true" aria-labelledby="bm-title" onClick={(e) => e.stopPropagation()}>
        <header className="bm-head">
          <div>
            <p className="bm-kicker">Buy storage</p>
            <h2 id="bm-title">Name your price</h2>
          </div>
          <button ref={closeRef} type="button" className="bm-close" aria-label="Close" onClick={onClose}>×</button>
        </header>

        <div className="bm-body">
          {step === 'done' ? (
            <div className="bm-done" role="status">
              <h3>Thanks, {form.name.split(' ')[0] || 'we have your request'}.</h3>
              <p>
                Your rate of {money(bid)}/mo for {monthsLabel(months)} is recorded for {unit.label}.
                We will contact you at {form.email} to confirm.
              </p>
              <button type="button" className="bm-btn bm-btn-primary" onClick={onClose}>Close</button>
            </div>
          ) : (
            <>
              <section className="bm-section">
                <div className="bm-section-head">
                  <h3><span>1</span> Choose a size</h3>
                  <div className="bm-arrows">
                    <button type="button" aria-label="Scroll sizes left" onClick={() => scrollBy(-1)}>‹</button>
                    <button type="button" aria-label="Scroll sizes right" onClick={() => scrollBy(1)}>›</button>
                  </div>
                </div>
                <div className="bm-scroller" ref={scrollerRef} role="group" aria-label="Storage sizes">
                  {UNITS.map((u) => (
                    <button key={u.id} type="button" className={`bm-card${u.id === unitId ? ' is-selected' : ''}`}
                      aria-pressed={u.id === unitId} onClick={() => chooseUnit(u.id)}>
                      <span className="bm-card-size">{u.label}</span>
                      <span className="bm-card-desc">{u.description}</span>
                      <span className="bm-card-price">Standard {money(u.standardRate)}/mo</span>
                    </button>
                  ))}
                </div>
              </section>

              {step === 'offer' && (
                <section className="bm-section">
                  <p className="bm-muted">Regular rate for a {unit.label} is <strong>{money(unit.standardRate)}/month</strong>. Offer what suits your budget.</p>

                  <div>
                    <label className="bm-label" htmlFor="bm-move-in">Move-in date</label>
                    <input id="bm-move-in" className="bm-date" type="date" min={todayISO()} max={lastISO()} value={moveIn}
                      onChange={(e) => setMoveIn(e.target.value)} />
                    {!dateOk(moveIn) && <p className="bm-hint">Pick a date within the next {MAX_MOVE_IN_DAYS} days.</p>}
                  </div>

                  <div className="bm-block">
                    <label className="bm-label" htmlFor="bm-rate">Your monthly budget (CAD)</label>
                    <div className="bm-budget">
                      <button type="button" className="bm-round" aria-label="Lower rate by $5" onClick={() => setBid(clampBid(bid - 5))}>−</button>
                      <div className="bm-price-input">
                        <span aria-hidden="true">$</span>
                        <input id="bm-rate" inputMode="numeric" aria-label="Your monthly rate" value={bid}
                          onChange={(e) => setBid(Number(e.target.value.replace(/\D/g, '')) || 0)} />
                      </div>
                      <button type="button" className="bm-round" aria-label="Raise rate by $5" onClick={() => setBid(clampBid(bid + 5))}>+</button>
                    </div>
                    <input className="bm-slider" type="range" aria-label="Monthly offer" aria-valuetext={`${money(bid)} a month`}
                      min={lowest} max={top} step={1} value={clampBid(bid)} style={{ '--fill': `${bidPct}%` }}
                      onChange={(e) => setBid(Number(e.target.value))} />
                    <div className="bm-scale">
                      <span>Too low</span>
                      <span>Negotiable</span>
                      <span>Standard rate ({money(unit.standardRate)}/mo)</span>
                    </div>
                  </div>

                  <div className="bm-meter" aria-live="polite">
                    <div className="bm-meter-bar">
                      <span className="bm-zone bm-zone-red" style={{ opacity: zone === 'red' ? 1 : 0.35 }} />
                      <span className="bm-zone bm-zone-orange" style={{ opacity: zone === 'orange' ? 1 : 0.35 }} />
                      <span className="bm-zone bm-zone-green" style={{ opacity: zone === 'green' ? 1 : 0.35 }} />
                      <span className="bm-marker" style={{ left: `${bidPct}%` }} />
                    </div>
                    <div className="bm-meter-labels"><span>Offer too low</span><span>Negotiable</span><span>Strong offer</span></div>
                    {zone && <p className="bm-status"><strong>{ZONE_TEXT[zone][0]}.</strong> {ZONE_TEXT[zone][1]}</p>}
                  </div>

                  {available && (
                    <div className="bm-block">
                      <div className="bm-term-readout">
                        <p className="bm-term-months">{monthsLabel(months)}</p>
                        <p className="bm-term-rate">{money(quote.rate)}<span>/mo</span></p>
                      </div>
                      <p className="bm-hint">The higher the rate, the longer the stay: {money(lowest)} is 1 month and {money(top)} is 12 months.</p>
                      <div className="bm-schedule" aria-hidden="true">
                        {cells.map((m) => (
                          <div key={m} className="bm-cell">
                            <div className={m <= months ? 'bm-cell-on' : 'bm-cell-off'} />
                            <span>{m}</span>
                          </div>
                        ))}
                      </div>
                      <div className="bm-schedule-text">
                        <div>
                          <p className="bm-strong">{months === 1 ? 'Month 1' : `Months 1–${months}`}: {money(quote.rate)}/mo</p>
                          <p className="bm-muted">Locked for this stay</p>
                        </div>
                        <div>
                          <p className="bm-strong">{months >= MONTH_RANGE.max ? 'Standard rate' : `Month ${months + 1} onwards`}: {money(quote.regular)}/mo</p>
                          <p className="bm-muted">{quote.savings > 0 ? `You save ${money(quote.savings)}/mo` : 'No discount'}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  <button type="button" className="bm-btn bm-btn-primary bm-wide" disabled={!canContinue}
                    onClick={() => setStep('details')}>
                    Continue with this rate
                  </button>
                </section>
              )}

              {step === 'details' && available && (
                <section className="bm-section">
                  <h3><span>2</span> Your details</h3>
                  <form className="bm-form" onSubmit={submit}>
                    <div className="bm-review">
                      <div><p className="bm-muted">Unit</p><p className="bm-strong">{unit.label}</p></div>
                      <div><p className="bm-muted">Move-in</p><p className="bm-strong">{moveIn}</p></div>
                      <div className="bm-wide-cell">
                        <p className="bm-muted">Rate</p>
                        <p className="bm-strong">{money(quote.rate)}/mo for {monthsLabel(months)}, then {money(quote.regular)}/mo</p>
                      </div>
                    </div>
                    <div className="bm-fields">
                      <label>Full name<input required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
                      <label>Email<input required type="email" maxLength={120} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
                      <label>Phone<input required type="tel" maxLength={30} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
                      <label className="bm-wide-cell">What will you store? <span className="bm-muted">(optional)</span>
                        <textarea rows={3} maxLength={500} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
                      </label>
                    </div>
                    <div className="bm-hp" aria-hidden="true">
                      <label>Website<input tabIndex={-1} autoComplete="off" value={form.website}
                        onChange={(e) => setForm({ ...form, website: e.target.value })} /></label>
                    </div>
                    <label className="bm-consent">
                      <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                      <span>
                        I understand that my rate of {money(quote.rate)}/month is valid for {monthsLabel(months)} from my move-in date.
                        Beginning in month {months + 1}, my monthly rent will automatically adjust to the regular rate of {money(quote.regular)}/month.
                      </span>
                    </label>
                    {submitError && <p className="bm-error" role="alert">{submitError}</p>}
                    <div className="bm-actions">
                      <button type="button" className="bm-btn bm-btn-outline" onClick={() => setStep('offer')}>Change my offer</button>
                      <button type="submit" className="bm-btn bm-btn-primary" disabled={submitting || !consent}>
                        {submitting ? 'Sending…' : 'Reserve this unit'}
                      </button>
                    </div>
                  </form>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
