'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Backup = require('../js/backup.js');

const today = '2026-12-22';

test('keine Erinnerung bei leerem Regal', () => {
  assert.equal(Backup.reminder({ bookCount: 0, today }), null);
});

test('noch nie gesichert: erst ab 5 Büchern', () => {
  assert.equal(Backup.reminder({ bookCount: 4, today }), null);
  assert.deepEqual(Backup.reminder({ bookCount: 5, today }), { kind: 'never' });
});

test('letzte Sicherung: bis 30 Tage still, danach Hinweis mit Tagen', () => {
  assert.equal(Backup.reminder({ lastExportDay: '2026-11-22', bookCount: 1, today }), null); // 30 Tage
  assert.deepEqual(Backup.reminder({ lastExportDay: '2026-11-21', bookCount: 1, today }), { kind: 'old', days: 31 });
});

test('über den Jahreswechsel richtig gezählt', () => {
  assert.equal(Backup.daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(Backup.daysBetween('2026-03-28', '2026-03-30'), 2); // Zeitumstellung egal
});

test('"Später" blendet 7 Tage aus', () => {
  const until = Backup.snoozeUntil(today);
  assert.equal(until, '2026-12-29');
  const input = { lastExportDay: '2026-01-01', bookCount: 9 };
  assert.equal(Backup.reminder({ ...input, snoozeUntil: until, today: '2026-12-28' }), null);
  assert.equal(Backup.reminder({ ...input, snoozeUntil: until, today: '2026-12-29' }).kind, 'old');
});

test('kaputte Angaben führen nicht zu falschen Hinweisen', () => {
  assert.equal(Backup.reminder({ lastExportDay: 'gestern', bookCount: 2, today }), null);
  assert.equal(Backup.reminder({ bookCount: 9, today: '' }), null);
});
