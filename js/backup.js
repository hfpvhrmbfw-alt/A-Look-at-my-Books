/*
  Erinnerung an die Sicherung (JSON-Export).

  Die Bücher liegen nur auf dem Gerät. Deshalb erinnert das Regal an eine Sicherung:
  - letzte Sicherung länger als REMIND_DAYS Tage her, oder
  - noch nie gesichert und mindestens MIN_BOOKS Bücher im Regal.
  "Später" blendet den Hinweis SNOOZE_DAYS Tage lang aus.

  Alle Tage als 'YYYY-MM-DD'; "heute" kommt als Parameter.
  Reine Logik ohne DOM (Browser: window.Backup, Node: require).
*/
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Backup = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const REMIND_DAYS = 30;
  const MIN_BOOKS = 5;
  const SNOOZE_DAYS = 7;
  const KEYS = { lastExport: 'buecher-tracker.lastExport', snooze: 'buecher-tracker.backupSnooze' };

  const DAY = 24 * 60 * 60 * 1000;
  const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

  function utc(day) {
    const [y, m, d] = day.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  }

  /** Ganze Tage von `from` bis `to` (beide 'YYYY-MM-DD'). */
  function daysBetween(from, to) {
    return Math.round((utc(to) - utc(from)) / DAY);
  }

  /** `day` plus n Tage. */
  function addDays(day, n) {
    return new Date(utc(day) + n * DAY).toISOString().slice(0, 10);
  }

  /**
   * Soll das Regal an eine Sicherung erinnern?
   * @param {{ lastExportDay: string|null, snoozeUntil: string|null, bookCount: number, today: string }} input
   * @returns {null | { kind: 'never' } | { kind: 'old', days: number }}
   */
  function reminder({ lastExportDay = null, snoozeUntil = null, bookCount = 0, today }) {
    if (!isDay(today) || !(bookCount > 0)) return null;
    if (isDay(snoozeUntil) && today < snoozeUntil) return null;
    if (!isDay(lastExportDay)) return bookCount >= MIN_BOOKS ? { kind: 'never' } : null;
    const days = daysBetween(lastExportDay, today);
    return days > REMIND_DAYS ? { kind: 'old', days } : null;
  }

  /** Bis wann "Später" den Hinweis ausblendet. */
  function snoozeUntil(today) {
    return addDays(today, SNOOZE_DAYS);
  }

  return { REMIND_DAYS, MIN_BOOKS, SNOOZE_DAYS, KEYS, reminder, snoozeUntil, daysBetween };
});
