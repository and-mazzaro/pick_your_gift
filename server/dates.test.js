import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeEventOccurrence, enrichRequestForAdmin } from './dates.js';

describe('computeEventOccurrence', () => {
  it('computes monthly mesiversario count and buy-by date', () => {
    const ev = {
      id: 1,
      title: 'Mesiversario',
      type: 'mesiversario',
      base_date: '2025-06-14',
      recurrence: 'monthly',
      lead_days: 10
    };
    const res = computeEventOccurrence(ev, '2026-12-01');
    assert.equal(res.next_occurrence, '2026-12-14');
    assert.equal(res.occurrence_number, 18);
    assert.equal(res.display_title, 'Mesiversario #18');
    assert.equal(res.buy_by_date, '2026-12-04');
    assert.equal(res.days_until_event, 13);
    assert.equal(res.days_until_buy_by, 3);
    assert.equal(res.urgency, 'prendere_ora');
  });

  it('clamps monthly day 31 in shorter months', () => {
    const ev = {
      id: 2,
      title: 'Mesiversario 31',
      type: 'mesiversario',
      base_date: '2026-01-31',
      recurrence: 'monthly',
      lead_days: 5
    };
    const res = computeEventOccurrence(ev, '2026-02-10');
    assert.equal(res.next_occurrence, '2026-02-28');
    assert.equal(res.buy_by_date, '2026-02-23');
  });

  it('rolls yearly anniversary to next year after passing', () => {
    const ev = {
      id: 3,
      title: 'Anniversario',
      type: 'anniversary',
      base_date: '2024-05-20',
      recurrence: 'yearly',
      lead_days: 21
    };
    const res = computeEventOccurrence(ev, '2026-12-01');
    assert.equal(res.next_occurrence, '2027-05-20');
    assert.equal(res.occurrence_number, 3);
    assert.equal(res.display_title, 'Anniversario (3° anno)');
    assert.equal(res.buy_by_date, '2027-04-29');
    assert.equal(res.urgency, 'lontano');
  });
});

describe('enrichRequestForAdmin', () => {
  it('prefers custom_buy_by over event buy_by_date and desired_date', () => {
    const ev = computeEventOccurrence(
      {
        id: 1,
        title: 'Natale',
        type: 'special',
        base_date: '2026-12-25',
        recurrence: 'none',
        lead_days: 14
      },
      '2026-12-01'
    );
    const map = new Map([[1, ev]]);
    const req = {
      id: 10,
      title: 'Regalo',
      admin_status: 'pianificato',
      event_id: 1,
      custom_buy_by: '2026-12-03',
      desired_date: '2026-12-20'
    };
    const out = enrichRequestForAdmin(req, map, '2026-12-01');
    assert.equal(out.buy_by_date, '2026-12-03');
    assert.equal(out.deadline_source, 'custom');
    assert.equal(out.purchase_urgency, 'prendere_ora');
  });
});
