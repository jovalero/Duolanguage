import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDailyGoalProgress,
  formatLevelProgress,
  getUserInitials,
  isNavRouteActive,
} from './navigation';

describe('navigation pure helpers', () => {
  it('formats full and abbreviated level progress accurately', () => {
    const zero = formatLevelProgress(0, 41);
    assert.equal(zero.pct, 0);
    assert.equal(zero.fullText, '0/41 lecciones · 0%');
    assert.equal(zero.shortText, '0/41 · 0%');

    const partial = formatLevelProgress(10, 41);
    assert.equal(partial.pct, 24);
    assert.equal(partial.fullText, '10/41 lecciones · 24%');
    assert.equal(partial.shortText, '10/41 · 24%');
  });

  it('matches active navigation routes without false positives', () => {
    assert.equal(isNavRouteActive('/', '/'), true);
    assert.equal(isNavRouteActive('/fichas', '/'), false);
    assert.equal(isNavRouteActive('/fichas', '/fichas'), true);
    assert.equal(isNavRouteActive('/fichas/mazo-1', '/fichas'), true);
    assert.equal(isNavRouteActive('/gramatica', '/juegos'), false);
  });

  it('derives clean 1-2 character initials from user emails', () => {
    assert.equal(getUserInitials('juan.perez@gmail.com'), 'JP');
    assert.equal(getUserInitials('carlosgomez2000@gmail.com'), 'CA');
    assert.equal(getUserInitials('a@dominio.com'), 'A');
    assert.equal(getUserInitials(null), 'U');
  });

  it('computes daily goal completion (1 lesson today = 100%)', () => {
    const empty = computeDailyGoalProgress({
      completedTimestamps: ['2026-11-27T15:00:00.000Z'],
      timeZone: 'America/Argentina/Buenos_Aires',
      todayIso: '2026-11-29',
    });
    assert.equal(empty.completedToday, 0);
    assert.equal(empty.pct, 0);
    assert.equal(empty.isCompleted, false);

    const completed = computeDailyGoalProgress({
      completedTimestamps: ['2026-11-29T18:00:00.000Z'],
      timeZone: 'America/Argentina/Buenos_Aires',
      todayIso: '2026-11-29',
    });
    assert.equal(completed.completedToday, 1);
    assert.equal(completed.pct, 100);
    assert.equal(completed.isCompleted, true);
  });
});
