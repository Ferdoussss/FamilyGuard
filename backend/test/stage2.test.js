import test from 'node:test';
import assert from 'node:assert/strict';
import { validDomain, validPackage, validLimit, validCoordinates, distanceMeters } from '../src/policies.js';

test('domain validation accepts hostnames and rejects URL paths',()=>{
  assert.equal(validDomain('example.com'),true);
  assert.equal(validDomain('sub.example.co.uk'),true);
  assert.equal(validDomain('https://example.com'),true);
  assert.equal(validDomain('example.com/path'),false);
  assert.equal(validDomain('javascript:alert(1)'),false);
});
test('package names are validated',()=>{
  assert.equal(validPackage('com.example.app'),true);
  assert.equal(validPackage('com.example'),true);
  assert.equal(validPackage('../bad'),false);
  assert.equal(validPackage('not a package'),false);
});
test('daily limits and coordinates are bounded',()=>{
  assert.equal(validLimit(120),true);
  assert.equal(validLimit(0),false);
  assert.equal(validLimit(1441),false);
  assert.equal(validCoordinates(37.7,-122.4),true);
  assert.equal(validCoordinates(91,0),false);
});
test('haversine distance is zero for identical coordinates',()=>{
  assert.equal(distanceMeters(10,20,10,20),0);
  assert.ok(distanceMeters(0,0,0,0.01)>1000);
});
