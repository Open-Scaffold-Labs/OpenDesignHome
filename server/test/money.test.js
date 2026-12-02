import test from 'node:test';
import assert from 'node:assert/strict';
import { dollarsToCents, centsToDollars } from '../src/money.js';

test('dollars convert to integer cents exactly', () => {
  assert.equal(dollarsToCents('12800'), 1280000);
  assert.equal(dollarsToCents(5495), 549500);
  assert.equal(dollarsToCents('19.99'), 1999);
  assert.equal(dollarsToCents(0.1 + 0.2), 30);
  assert.equal(dollarsToCents(1.005), 101, 'half up');
  assert.equal(dollarsToCents('0.004'), 0);
  assert.equal(dollarsToCents(null), null);
  assert.equal(dollarsToCents(''), null);
  for (const bad of ['abc', '-1', NaN, Infinity, '1e5', '9999999999999999']) {
    assert.throws(() => dollarsToCents(bad), RangeError, String(bad));
  }
});

test('cents convert back to a two-decimal dollar string', () => {
  assert.equal(centsToDollars(549500), '5495.00');
  assert.equal(centsToDollars('1999'), '19.99');
  assert.equal(centsToDollars(5), '0.05');
  assert.equal(centsToDollars(null), null);
});

test('dollars -> cents -> dollars round-trips for every cent value sampled', () => {
  for (let c = 0; c < 200000; c += 37) {
    assert.equal(dollarsToCents(centsToDollars(c)), c);
  }
});

test('numbers convert through their exact decimal string, with no preliminary rounding', () => {
  assert.equal(dollarsToCents(1.0049999), 100, 'must not round to 1.005 first');
  assert.equal(dollarsToCents('1.0049999'), 100, 'string and number agree');
  assert.equal(dollarsToCents(1.0050001), 101);
  assert.equal(dollarsToCents(0.0049999), 0);
  assert.equal(dollarsToCents(0.005), 1, 'an exact half rounds away from zero');
  assert.equal(dollarsToCents('2.675'), 268);
  assert.equal(dollarsToCents(1e-7), 0, 'exponent notation is expanded, not rejected');
  assert.equal(dollarsToCents(5e-3), 1);
  assert.equal(dollarsToCents(1.5e3), 150000);
  assert.equal(dollarsToCents(-0), 0);
  assert.equal(dollarsToCents(99999999.99), 9999999999);
  assert.equal(dollarsToCents('100000000000.00'), 10000000000000, 'upper bound is accepted');
  assert.throws(() => dollarsToCents('100000000000.01'), RangeError);
  assert.throws(() => dollarsToCents(1e21), RangeError, 'huge numbers are out of range, not mangled');
  assert.throws(() => dollarsToCents(-0.01), RangeError);
});
