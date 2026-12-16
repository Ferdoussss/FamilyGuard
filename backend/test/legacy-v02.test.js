import test from 'node:test';
import assert from 'node:assert/strict';
import { validPackage, validDomain, distanceMeters } from '../legacy-v02/stage2.js';

test('accepts Android package identifiers and rejects malformed values', () => {
  assert.equal(validPackage('com.example.app'), true);
  assert.equal(validPackage('com.example'), true);
  assert.equal(validPackage('bad package'), false);
  assert.equal(validPackage(''), false);
});

test('normalizes supported domain validation', () => {
  assert.equal(validDomain('example.com'), true);
  assert.equal(validDomain('sub.example.co.uk'), true);
  assert.equal(validDomain('https://example.com/'), true);
  assert.equal(validDomain('not a domain'), false);
  assert.equal(validDomain('localhost'), false);
});

test('geofence distance is zero at identical coordinates and increases with separation', () => {
  assert.equal(distanceMeters(0, 0, 0, 0), 0);
  assert.ok(distanceMeters(0, 0, 0, 1) > 100000);
});
