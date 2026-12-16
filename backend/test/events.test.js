import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSensitivePackage,
  looksLikeLoginAlert,
  normalizeEvent,
  redactOtp,
  validPackageName,
} from '../legacy-v02/events.js';

const NOW = 1_800_000_000_000;

test('one-time codes are redacted when the message is about a code', () => {
  assert.equal(redactOtp('Your OTP is 448213'), 'Your OTP is [code hidden]');
  assert.equal(redactOtp('Your code is 448213'), 'Your code is [code hidden]');
  assert.equal(redactOtp('verification code 448-213'), 'verification code [code hidden]');
  assert.equal(redactOtp('2FA: 908172'), '2FA: [code hidden]');
  assert.equal(redactOtp('security code 12345678'), 'security code [code hidden]');
});

test('ordinary numbers are left alone', () => {
  assert.equal(redactOtp('Call me on 9812345678'), 'Call me on 9812345678');
  assert.equal(redactOtp('Rs 250 debited from A/c XX4412'), 'Rs 250 debited from A/c XX4412');
  assert.equal(redactOtp(''), '');
  assert.equal(redactOtp(undefined), '');
  assert.equal(redactOtp(42), '');
});

test('package names are validated', () => {
  assert.equal(validPackageName('com.whatsapp'), true);
  assert.equal(validPackageName('com.example.app'), true);
  assert.equal(validPackageName('not a package'), false);
  assert.equal(validPackageName('../../etc/passwd'), false);
  assert.equal(validPackageName(''), false);
});

test('chat notification keeps sender and text, with codes removed', () => {
  const event = normalizeEvent({
    id: 'a1',
    type: 'notification',
    ts: NOW - 1000,
    ref: '0|com.whatsapp|1|null|10',
    dedupe: 'notif:0|com.whatsapp|1|null|10',
    payload: {
      pkg: 'com.whatsapp',
      app: 'WhatsApp',
      kind: 'message',
      title: 'Amma',
      text: 'Your OTP is 448213, do not share',
      sender: 'Amma',
    },
  }, NOW);

  assert.equal(event.type, 'notification');
  assert.equal(event.ref, '0|com.whatsapp|1|null|10');
  const payload = JSON.parse(event.payload);
  assert.equal(payload.sender, 'Amma');
  assert.equal(payload.kind, 'message');
  assert.ok(!payload.text.includes('448213'));
  assert.ok(payload.text.includes('[code hidden]'));
});

test('unknown event types are dropped', () => {
  assert.equal(normalizeEvent({ type: 'keylogger', ts: NOW, payload: {} }, NOW), null);
  assert.equal(normalizeEvent({ type: 'login_alert', ts: NOW, payload: {} }, NOW), null);
  assert.equal(normalizeEvent(null, NOW), null);
});

test('timestamps outside the retention window are clamped', () => {
  const old = normalizeEvent({ id: 'x', type: 'call', ts: 1, payload: {} }, NOW);
  assert.ok(old.ts >= NOW - 90 * 86400000);
  const future = normalizeEvent({ id: 'y', type: 'call', ts: NOW + 86400000, payload: {} }, NOW);
  assert.ok(future.ts <= NOW + 5 * 60000);
});

test('dedupe key defaults to the client id', () => {
  const event = normalizeEvent({ id: 'client-1', type: 'sms', ts: NOW, payload: {} }, NOW);
  assert.equal(event.dedupe, 'client-1');
  const explicit = normalizeEvent({ id: 'client-2', type: 'sms', ts: NOW, dedupe: 'sms:9', payload: {} }, NOW);
  assert.equal(explicit.dedupe, 'sms:9');
});

test('call and sms payloads are normalised', () => {
  const call = normalizeEvent({
    id: 'c', type: 'call', ts: NOW,
    payload: { number: '+91 98123 45678', name: 'Amma', callType: 'missed', duration: -5 },
  }, NOW);
  const callPayload = JSON.parse(call.payload);
  assert.equal(callPayload.callType, 'missed');
  assert.equal(callPayload.duration, 0);
  assert.equal(callPayload.number, '+91 98123 45678');

  const bogus = normalizeEvent({ id: 'c2', type: 'call', ts: NOW, payload: { callType: 'drop table' } }, NOW);
  assert.equal(JSON.parse(bogus.payload).callType, 'unknown');

  const sms = normalizeEvent({ id: 's', type: 'sms', ts: NOW, payload: { address: '+9198', body: 'hi', direction: 'out' } }, NOW);
  assert.equal(JSON.parse(sms.payload).direction, 'out');
  const defaulted = normalizeEvent({ id: 's2', type: 'sms', ts: NOW, payload: { direction: 'sideways' } }, NOW);
  assert.equal(JSON.parse(defaulted.payload).direction, 'in');
});

test('invalid package identifiers are not stored', () => {
  const event = normalizeEvent({
    id: 'p', type: 'notification', ts: NOW,
    payload: { pkg: 'not a package', title: 'Hi', text: 'there' },
  }, NOW);
  assert.equal(JSON.parse(event.payload).pkg, undefined);
});

test('login alerts are flagged rather than duplicated', () => {
  const event = normalizeEvent({
    id: 'l', type: 'notification', ts: NOW,
    payload: { pkg: 'com.google.android.gms', title: 'New sign-in on Pixel', loginAlert: true, kind: 'system' },
  }, NOW);
  assert.equal(JSON.parse(event.payload).loginAlert, true);
});

test('oversized text is truncated instead of stored whole', () => {
  const event = normalizeEvent({
    id: 'big', type: 'sms', ts: NOW, payload: { body: 'x'.repeat(50000) },
  }, NOW);
  assert.ok(JSON.parse(event.payload).body.length <= 1000);
});

test('sensitive packages are dropped by the server too', () => {
  const make = (pkg) => ({
    id: 'e1',
    type: 'notification',
    ts: NOW - 1000,
    dedupe: 'x:' + pkg,
    payload: { pkg, title: 'Bank', text: 'Rs 250 debited' },
  });
  assert.equal(normalizeEvent(make('com.google.android.apps.authenticator2'), NOW), null);
  assert.equal(normalizeEvent(make('com.lastpass.lpandroid'), NOW), null);
  assert.equal(normalizeEvent(make('com.hdfcbank.mobilebanking'), NOW), null);
  assert.equal(normalizeEvent(make('com.some.banking.app'), NOW), null);
  const kept = normalizeEvent(make('com.whatsapp'), NOW);
  assert.ok(kept);
  assert.equal(JSON.parse(kept.payload).pkg, 'com.whatsapp');
  assert.equal(isSensitivePackage('com.whatsapp'), false);
  assert.equal(isSensitivePackage(''), false);
});

test('sign-in notices are detected when the client omits the flag', () => {
  const ev = normalizeEvent(
    {
      id: 'e2',
      type: 'notification',
      ts: NOW - 1000,
      dedupe: 'login:1',
      payload: { pkg: 'com.google.android.gm', title: 'Security alert', text: 'New sign-in on Chrome' },
    },
    NOW
  );
  assert.equal(JSON.parse(ev.payload).loginAlert, true);

  const chat = normalizeEvent(
    {
      id: 'e3',
      type: 'notification',
      ts: NOW - 1000,
      dedupe: 'login:2',
      payload: { pkg: 'com.whatsapp', kind: 'message', title: 'Amma', text: 'Dinner at 8?' },
    },
    NOW
  );
  assert.equal(JSON.parse(chat.payload).loginAlert, false);
  assert.equal(looksLikeLoginAlert('Login from an unrecognised device'), true);
  assert.equal(looksLikeLoginAlert('Dinner at 8?'), false);
});
