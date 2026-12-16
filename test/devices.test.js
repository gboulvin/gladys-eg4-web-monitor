import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DEVICE_POLL_FREQUENCIES, DEVICE_TRANSPORTS } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  DEVICE_BLUEPRINTS,
  buildDiscoveredDevices,
  buildTransportEntries,
  createPoller,
} from '../src/devices/index.js';
import {
  BATTERY_LOW_TRIGGER,
  FEATURE,
  GRID_STATUS_TRIGGER,
  INVERTER_FAULT_TRIGGER,
  inverter,
  pollInverter,
  resetInverterState,
} from '../src/devices/inverter.js';
import { normalizeConfig } from '../src/config.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const config = normalizeConfig({ serial_number: '4512345678', local_host: 'gw' });

const reading = (overrides = {}) => ({
  pvPower: 1000,
  energyToday: 4.2,
  batteryLevel: 60,
  batteryVoltage: 52,
  batteryChargePower: 0,
  batteryDischargePower: 100,
  gridImportPower: 0,
  gridExportPower: 0,
  gridVoltage: 230,
  gridAvailable: true,
  homePower: 800,
  temperature: 35,
  faultCode: 0,
  ...overrides,
});

// Feed the poll with scripted readings instead of the network.
const scripted = (...readings) => {
  const queue = [...readings];
  return { local: async () => queue.shift() };
};

beforeEach(() => resetInverterState());

test('nothing is discovered before the serial number is set', () => {
  const gladys = createFakeGladys();
  assert.deepEqual(buildDiscoveredDevices(gladys, normalizeConfig()), []);
  assert.deepEqual(buildTransportEntries(gladys, normalizeConfig()), []);
});

test('Gladys accepts the discovery payload', async () => {
  const gladys = createFakeGladys();
  await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, config));
  assert.equal(gladys.fake.discoveredDevices.length, DEVICE_BLUEPRINTS.length);
});

test('the external id is built from the serial number', () => {
  const gladys = createFakeGladys();
  const [device] = buildDiscoveredDevices(gladys, config);
  assert.equal(device.external_id, gladys.externalIds('inverter', '4512345678').device);
});

test('every feature carries the columns Gladys needs to create it', () => {
  const gladys = createFakeGladys();
  for (const device of buildDiscoveredDevices(gladys, config)) {
    for (const feature of device.features) {
      const where = `${device.name} / ${feature.name}`;
      assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min`);
      assert.ok(Number.isFinite(feature.max), `${where}: max`);
      assert.ok(feature.min <= feature.max, `${where}: min <= max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('the inverter is polled once a minute, and has a feature per published value', () => {
  const gladys = createFakeGladys();
  const [device] = buildDiscoveredDevices(gladys, config);
  assert.equal(device.poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
  assert.equal(device.features.length, Object.keys(FEATURE).length);
});

test('a poll publishes every value', async () => {
  const gladys = createFakeGladys();
  await pollInverter(gladys, config, scripted(reading()));
  const level = gladys.externalIds('inverter', '4512345678').feature(FEATURE.BATTERY_LEVEL);
  assert.equal(gladys.fake.states.find((s) => s.device_feature_external_id === level).state, 60);
  assert.equal(gladys.fake.states.length, Object.keys(FEATURE).length);
});

test('no event fires on the first reading', async () => {
  const gladys = createFakeGladys();
  await pollInverter(gladys, config, scripted(reading({ batteryLevel: 5, faultCode: 3 })));
  assert.equal(gladys.fake.sceneEvents.length, 0);
});

test('battery_low fires once when the level crosses the threshold', async () => {
  const gladys = createFakeGladys();
  const deps = scripted(
    reading({ batteryLevel: 25 }),
    reading({ batteryLevel: 19 }),
    reading({ batteryLevel: 18 }),
  );
  await pollInverter(gladys, config, deps);
  await pollInverter(gladys, config, deps);
  await pollInverter(gladys, config, deps);
  assert.equal(gladys.fake.sceneEvents.length, 1);
  assert.equal(gladys.fake.sceneEvents[0].key, BATTERY_LOW_TRIGGER);
  assert.equal(gladys.fake.sceneEvents[0].data.battery_level, 19);
});

test('grid_status_changed fires on a loss and on the restoration', async () => {
  const gladys = createFakeGladys();
  const deps = scripted(
    reading(),
    reading({ gridAvailable: false }),
    reading({ gridAvailable: false }),
    reading(),
  );
  for (let i = 0; i < 4; i += 1) await pollInverter(gladys, config, deps);
  assert.deepEqual(
    gladys.fake.sceneEvents.map((e) => [e.key, e.data.status]),
    [
      [GRID_STATUS_TRIGGER, 'lost'],
      [GRID_STATUS_TRIGGER, 'restored'],
    ],
  );
});

test('inverter_fault fires on a new fault code only', async () => {
  const gladys = createFakeGladys();
  const deps = scripted(reading(), reading({ faultCode: 7 }), reading({ faultCode: 7 }), reading());
  for (let i = 0; i < 4; i += 1) await pollInverter(gladys, config, deps);
  assert.equal(gladys.fake.sceneEvents.length, 1);
  assert.equal(gladys.fake.sceneEvents[0].key, INVERTER_FAULT_TRIGGER);
  assert.equal(gladys.fake.sceneEvents[0].data.fault_code, 7);
});

test('event data only carries keys the trigger declares', async () => {
  const gladys = createFakeGladys();
  const deps = scripted(
    reading(),
    reading({ batteryLevel: 1, gridAvailable: false, faultCode: 9 }),
  );
  await pollInverter(gladys, config, deps);
  await pollInverter(gladys, config, deps);
  assert.equal(gladys.fake.sceneEvents.length, 3);
  for (const { key, data } of gladys.fake.sceneEvents) {
    const trigger = manifest.scene_triggers.find((t) => t.key === key);
    const declared = [...trigger.fields, ...trigger.variables].map((f) => f.key);
    for (const [name, value] of Object.entries(data)) {
      assert.ok(declared.includes(name), `${key}: data.${name} is not declared`);
      assert.notEqual(typeof value, 'object');
    }
    assert.equal(data.device, gladys.externalIds('inverter', '4512345678').device);
  }
});

test('a failed read marks the device unreachable, then recovers', async () => {
  const gladys = createFakeGladys();
  await assert.rejects(
    pollInverter(gladys, config, {
      local: async () => {
        throw new Error('timeout');
      },
    }),
    /timeout/,
  );
  assert.equal(inverter.transport(gladys, config).transport, DEVICE_TRANSPORTS.UNREACHABLE);
  await pollInverter(gladys, config, scripted(reading()));
  assert.equal(inverter.transport(gladys, config).transport, DEVICE_TRANSPORTS.LOCAL);
});

test('transport reports the cloud as degraded when local was preferred but failed', async () => {
  const gladys = createFakeGladys();
  const both = normalizeConfig({
    serial_number: '4512345678',
    local_host: 'gw',
    cloud_username: 'a',
    cloud_password: 'b',
  });
  await pollInverter(gladys, both, {
    local: async () => {
      throw new Error('refused');
    },
    remote: async () => reading(),
  });
  const entry = inverter.transport(gladys, both);
  assert.equal(entry.transport, DEVICE_TRANSPORTS.CLOUD);
  assert.equal(entry.degraded, true);
  assert.ok(entry.message.en);
  await gladys.publishTransports(buildTransportEntries(gladys, both));
});

test('the poller honors poll_frequency and the poll tolerance', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 0 });
  const gladys = createFakeGladys();
  const device = { external_id: inverter.deviceExternalId(gladys, config) };
  let reads = 0;
  const slow = normalizeConfig({ ...config, poll_frequency: 300 });
  const poll = createPoller();
  const countingInverter = { ...inverter, onPoll: async () => void (reads += 1) };
  DEVICE_BLUEPRINTS.splice(0, 1, countingInverter);
  try {
    assert.equal(await poll(gladys, device, slow), true);
    t.mock.timers.tick(60_000);
    assert.equal(await poll(gladys, device, slow), false, 'too early');
    t.mock.timers.tick(250_000);
    assert.equal(await poll(gladys, device, slow), true, 'due within the tolerance');
    assert.equal(reads, 2);
  } finally {
    DEVICE_BLUEPRINTS.splice(0, 1, inverter);
  }
});
