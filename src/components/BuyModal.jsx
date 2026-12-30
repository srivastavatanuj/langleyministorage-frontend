import React, { useEffect, useRef, useState } from 'react';
import { API_BASE, DEFAULT_BID_SHARE, MAX_MOVE_IN_DAYS, MIN_BID_SHARE } from '../config/api';
import './BuyModal.css';

const ACCEPTABLE = ['standard', 'green', 'orange'];
const STATUS = {
  standard: { label: 'Standard rate', tone: 'good', text: 'Matches our standard rate. No introductory term applies.' },
  green: { label: 'Strong offer', tone: 'good', text: 'You can lock this rate with any introductory term shown below.' },
  orange: { label: 'Negotiable', tone: 'warn', text: 'You can lock this rate with a 3-month introductory term.' },
  red: { label: 'Too low', tone: 'bad', text: 'We can’t accept that offer, but here is our lowest available rate.' },
};

const money = (n) => `$${Math.round(n).toLocaleString('en-CA')}`;
const isoDate = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const todayISO = () => isoDate(new Date());
const lastISO = () => {
  const d = new Date();
  d.setDate(d.getDate() + MAX_MOVE_IN_DAYS);
  return isoDate(d);
};
const dateOk = (v) => Boolean(v) && v >= todayISO() && v <= lastISO();

async function readJson(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Something went wrong. Please try again.');
  return data;
}

function termText({ rate, regular, promoMonths }) {
  if (!promoMonths) return `${money(regular)}/mo standard rate, month-to-month`;
  return `${money(rate)}/mo for ${promoMonths} months, then ${money(regular)}/mo`;
}

function consentText({ rate, regular, promoMonths }) {
  if (!promoMonths) {
    return `I understand the standard rate of ${money(regular)}/month applies. The rental is month-to-month and can be cancelled with notice.`;
  }
  return (
    `I understand my rate of ${money(rate)}/month is a limited-time introductory offer valid for ${promoMonths} months ` +
    `from my move-in date. Beginning in month ${promoMonths + 1}, my rent will automatically adjust to the facility’s ` +
    `standard monthly rate of ${money(regular)}/month. The rental is month-to-month and can be cancelled with notice.`
  );
}

export default function BuyModal({ open, onClose }) {
  const [units, setUnits] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [unitId, setUnitId] = useState(null);
  const [bid, setBid] = useState(0);
  const [promoMonths, setPromoMonths] = useState(0);
  const [moveIn, setMoveIn] = useState('');
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState('');
  const [step, setStep] = useState('offer'); // offer | details | done
  const [form, setForm] = useState({ name: '', email: '', phone: '', notes: '', website: '' });
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const scrollerRef = useRef(null);
  const closeRef = useRef(null);

  const unit = units.find((u) => u.id === unitId) || null;
  const minBid = unit ? Math.round(unit.regular * MIN_BID_SHARE) : 0;
  const maxBid = unit ? unit.regular : 0;

  // Load public unit data once, when the modal first opens.
  useEffect(() => {
    if (!open || units.length || loadError) return;
    fetch(`${API_BASE}/units`)
      .then(readJson)
      .then((list) => {
        setUnits(list);
        if (list.length) {
          setUnitId(list[0].id);
          setBid(Math.round(list[0].regular * DEFAULT_BID_SHARE));
        }
      })
      .catch(() => setLoadError('We could not load unit prices right now. Please call the office.'));
  }, [open, units.length, loadError]);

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

  // Ask the server to judge the offer. Reserve floors never reach the browser.
  useEffect(() => {
    if (!open || !unitId || !bid) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`${API_BASE}/quote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unit: unitId, bid }),
        signal: controller.signal,
      })
        .then(readJson)
        .then((data) => {
          setQuote(data);
          setQuoteError('');
          setPromoMonths((prev) => {
            if (data.promoOptions.includes(prev)) return prev;
            return data.promoOptions.length ? data.promoOptions[data.promoOptions.length - 1] : 0;
          });
        })
        .catch((err) => {
          if (err.name !== 'AbortError') setQuoteError(err.message);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, unitId, bid]);

  if (!open) return null;

  function chooseUnit(id) {
    const next = units.find((u) => u.id === id);
    if (!next) return;
    setUnitId(id);
    setBid(Math.round(next.regular * DEFAULT_BID_SHARE));
    setQuote(null);
    setPromoMonths(0);
    setStep('offer');
  }

  function scrollBy(dir) {
    scrollerRef.current?.scrollBy({ left: dir * 260, behavior: 'smooth' });
  }

  const clamp = (v) => Math.min(maxBid, Math.max(minBid, Math.round(v)));
  const meterPct = maxBid > minBid ? ((clamp(bid) - minBid) / (maxBid - minBid)) * 100 : 0;
  const canContinue = Boolean(
    quote && ACCEPTABLE.includes(quote.status) && dateOk(moveIn) && (quote.status === 'standard' || promoMonths > 0)
  );
  const terms = quote ? { rate: quote.rate, regular: quote.regular, promoMonths } : null;

  async function submit(event) {
    event.preventDefault();
    setSubmitting(true);
    setSubmitError('');
    try {
      await readJson(
        await fetch(`${API_BASE}/booking`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ unit: unitId, bid, promoMonths, moveInDate: moveIn, consent, ...form }),
        })
      );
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
            <h2 id="bm-title">Reserve your unit</h2>
          </div>
          <button ref={closeRef} type="button" className="bm-close" aria-label="Close" onClick={onClose}>×</button>
        </header>

        <div className="bm-body">
          {loadError && <p className="bm-error" role="alert">{loadError}</p>}

          {step === 'done' ? (
            <div className="bm-done" role="status">
              <h3>Thanks, {form.name.split(' ')[0] || 'we have your request'}.</h3>
              <p>
                We have your offer for {unit?.label} at {terms ? money(terms.rate) : ''}/mo.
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
                  {units.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      className={`bm-card${u.id === unitId ? ' is-selected' : ''}`}
                      aria-pressed={u.id === unitId}
                      onClick={() => chooseUnit(u.id)}
                    >
                      <span className="bm-card-size">{u.label}</span>
                      <span className="bm-card-desc">{u.description}</span>
                      <span className="bm-card-price">Standard {money(u.regular)}/mo</span>
                    </button>
                  ))}
                </div>
              </section>

              {unit && step === 'offer' && (
                <section className="bm-section">
                  <h3><span>2</span> Make your offer</h3>
                  <div className="bm-offer">
                    <div className="bm-price-row">
                      <div className="bm-price-input">
                        <span aria-hidden="true">$</span>
                        <input
                          aria-label="Your monthly offer"
                          type="number"
                          inputMode="numeric"
                          min={minBid}
                          max={maxBid}
                          value={bid}
                          onChange={(e) => setBid(Number(e.target.value) || 0)}
                        />
                        <span aria-hidden="true">/mo</span>
                      </div>
                      <div className="bm-steppers">
                        <button type="button" aria-label="Lower offer by $5" onClick={() => setBid(clamp(bid - 5))}>−</button>
                        <button type="button" aria-label="Raise offer by $5" onClick={() => setBid(clamp(bid + 5))}>+</button>
                      </div>
                    </div>

                    <input
                      className="bm-slider"
                      type="range"
                      aria-label="Adjust your offer"
                      min={minBid}
                      max={maxBid}
                      step={1}
                      value={clamp(bid)}
                      onChange={(e) => setBid(Number(e.target.value))}
                    />
                    <div className="bm-scale"><span>{money(minBid)}</span><span>Standard {money(maxBid)}</span></div>

                    <div className="bm-meter" aria-live="polite">
                      <div className="bm-meter-bar">
                        <span className="bm-zone bm-zone-bad" />
                        <span className="bm-zone bm-zone-warn" />
                        <span className="bm-zone bm-zone-good" />
                        <span className="bm-marker" style={{ left: `${meterPct}%` }} />
                      </div>
                      <div className="bm-meter-labels"><span>Too low</span><span>Negotiable</span><span>Strong offer</span></div>
                      {quote ? (
                        <p className={`bm-status bm-status-${STATUS[quote.status].tone}`}>
                          <strong>{STATUS[quote.status].label}.</strong> {STATUS[quote.status].text}
                        </p>
                      ) : (
                        <p className="bm-status">Checking your offer…</p>
                      )}
                      {quoteError && <p className="bm-error" role="alert">{quoteError}</p>}
                    </div>

                    {quote?.status === 'red' && (
                      <div className="bm-counter">
                        <div>
                          <p className="bm-muted">Lowest available rate</p>
                          <p className="bm-counter-price">{money(quote.rate)}/mo</p>
                        </div>
                        <button type="button" className="bm-btn bm-btn-outline" onClick={() => setBid(quote.rate)}>Use this rate</button>
                      </div>
                    )}

                    {quote && quote.promoOptions.length > 0 && (
                      <div>
                        <p className="bm-label">Introductory term</p>
                        <div className="bm-chips" role="group" aria-label="Introductory term">
                          {quote.promoOptions.map((m) => (
                            <button key={m} type="button" className={`bm-chip${promoMonths === m ? ' is-selected' : ''}`}
                              aria-pressed={promoMonths === m} onClick={() => setPromoMonths(m)}>
                              {m} months
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="bm-label" htmlFor="bm-move-in">Move-in date</label>
                      <input id="bm-move-in" className="bm-date" type="date" min={todayISO()} max={lastISO()} value={moveIn}
                        onChange={(e) => setMoveIn(e.target.value)} />
                      {!dateOk(moveIn) && <p className="bm-hint">Pick a date within the next {MAX_MOVE_IN_DAYS} days.</p>}
                    </div>

                    {terms && ACCEPTABLE.includes(quote.status) && (
                      <div className="bm-summary">
                        <p className="bm-muted">Your rate for {unit.label}</p>
                        <p className="bm-summary-price">{termText(terms)}</p>
                      </div>
                    )}

                    <button type="button" className="bm-btn bm-btn-primary bm-wide" disabled={!canContinue}
                      onClick={() => setStep('details')}>
                      Continue with this rate
                    </button>
                  </div>
                </section>
              )}

              {unit && step === 'details' && terms && (
                <section className="bm-section">
                  <h3><span>3</span> Your details</h3>
                  <form className="bm-form" onSubmit={submit}>
                    <div className="bm-review">
                      <div><p className="bm-muted">Unit</p><p className="bm-strong">{unit.label}</p></div>
                      <div><p className="bm-muted">Move-in</p><p className="bm-strong">{moveIn}</p></div>
                      <div className="bm-wide-cell"><p className="bm-muted">Rate</p><p className="bm-strong">{termText(terms)}</p></div>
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
                      <span>{consentText(terms)}</span>
                    </label>
                    {submitError && <p className="bm-error" role="alert">{submitError}</p>}
                    <div className="bm-actions">
                      <button type="button" className="bm-btn bm-btn-outline" onClick={() => setStep('offer')}>Back</button>
                      <button type="submit" className="bm-btn bm-btn-primary" disabled={!consent || submitting}>
                        {submitting ? 'Sending…' : `Send request for ${money(terms.rate)}/mo`}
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
