import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, hasCloud, hasLocal, normalizeConfig } from '../src/config.js';

test('normalizeConfig returns the defaults for an empty config', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('normalizeConfig forces the types and trims the text fields', () => {
  const config = normalizeConfig({
    serial_number: ' 4512345678 ',
    local_host: ' 192.168.1.50 ',
    local_port: '503',
    poll_frequency: '120',
    cloud_region: 'unknown',
    cloud_password: ' secret ',
  });
  assert.equal(config.serial_number, '4512345678');
  assert.equal(config.local_host, '192.168.1.50');
  assert.equal(config.local_port, 503);
  assert.equal(config.poll_frequency, 120);
  assert.equal(config.cloud_region, 'us', 'an unknown portal falls back to the default');
  assert.equal(config.cloud_password, ' secret ', 'passwords are never trimmed');
});

test('a garbage number falls back to the default', () => {
  assert.equal(normalizeConfig({ local_port: 'abc' }).local_port, 502);
});

test('GLADYS_PREFER_LOCAL is true unless explicitly false', () => {
  assert.equal(normalizeConfig({}).GLADYS_PREFER_LOCAL, true);
  assert.equal(normalizeConfig({ GLADYS_PREFER_LOCAL: false }).GLADYS_PREFER_LOCAL, false);
});

test('hasLocal and hasCloud tell which channels are configured', () => {
  assert.equal(hasLocal(normalizeConfig()), false);
  assert.equal(hasCloud(normalizeConfig({ cloud_username: 'a' })), false);
  assert.equal(hasLocal(normalizeConfig({ local_host: 'x' })), true);
  assert.equal(hasCloud(normalizeConfig({ cloud_username: 'a', cloud_password: 'b' })), true);
});
