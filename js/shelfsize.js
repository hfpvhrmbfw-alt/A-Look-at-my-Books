/*
  Größe der Marken im Regal: rechnet die Stellung des Reglers in Spalten um.

  Der Regler läuft frei von 0 (kleinste Marken) bis 1000 (größte), das Regal wechselt immer
  ganze Spalten. Gespeichert wird die Reglerstellung im localStorage unter
  "buecher-tracker.regal-groesse" (nur dieses Gerät, getrennt von den Buchdaten, nicht im Export).
  Ohne gespeicherte Wahl gilt die bisherige Größe (Marken ab 140 px Breite).

  Reine Logik (Browser: window.ShelfSize, Node: require).
*/
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ShelfSize = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STORAGE_KEY = 'buecher-tracker.regal-groesse';
  const MAX = 1000;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  /** Wenigste und meiste Spalten bei dieser Regalbreite: Handy 2 bis 6, darüber je nach Platz. */
  function bounds(width) {
    if (width < 500) return { min: 2, max: 6 };
    return { min: Math.max(2, Math.round(width / 260)), max: Math.floor(width / 54) };
  }

  /** Reglerstellung zu einer Spaltenzahl (auch Zwischenwerte, für die Zwei-Finger-Geste). */
  function valueFor(cols, width) {
    const { min, max } = bounds(width);
    return Math.round(MAX * (max - clamp(cols, min, max)) / (max - min));
  }

  /** Spaltenzahl zu einer Reglerstellung; ohne Wahl (null) so viele wie vor dem Regler. */
  function colsFor(value, width) {
    const { min, max } = bounds(width);
    if (value == null) return clamp(Math.floor((width + 16) / 156), min, max);
    return Math.round(max - (max - min) * clamp(value, 0, MAX) / MAX);
  }

  /** Abstände und Dichte: 'voll' (Titel, Autor:in, Angabe), 'titel' oder 'bogen' (nur Marken). */
  function layout(cols, width) {
    const stampWith = (gap) => (width - gap * (cols - 1)) / cols;
    if (stampWith(16) >= 120) return { gapX: 16, gapY: 22, density: 'voll' };
    if (stampWith(12) >= 74) return { gapX: 12, gapY: 16, density: 'titel' };
    return { gapX: 8, gapY: 12, density: 'bogen' };
  }

  function load(storage) {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      const n = raw === null || raw === '' ? NaN : Number(raw);
      return Number.isFinite(n) ? clamp(n, 0, MAX) : null;
    } catch (err) {
      return null;
    }
  }

  function save(storage, value) {
    try { storage.setItem(STORAGE_KEY, String(value)); } catch (err) { /* gilt dann nur bis zum Schließen */ }
  }

  return { STORAGE_KEY, MAX, bounds, valueFor, colsFor, layout, load, save };
});
