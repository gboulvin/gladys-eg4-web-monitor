import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { resetInverterState } from '../src/devices/inverter.js';
import { normalizeConfig } from '../src/config.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const config = normalizeConfig({ serial_number: '4512345678', local_host: 'gw' });
const READING = {
  pvPower: 1500,
  energyToday: 3,
  batteryLevel: 64,
  batteryVoltage: 52,
  batteryChargePower: 0,
  batteryDischargePower: 0,
  gridImportPower: 0,
  gridExportPower: 0,
  gridVoltage: 230,
  gridAvailable: true,
  homePower: 500,
  temperature: 30,
  faultCode: 0,
};

beforeEach(() => resetInverterState());

test('refresh_inverter reads now and returns exactly the declared outputs', async () => {
  const gladys = createFakeGladys();
  const outputs = await SCENE_ACTIONS.refresh_inverter(gladys, {
    fields: {},
    config,
    deps: { local: async () => READING },
  });
  assert.deepEqual(outputs, { battery_level: 64, solar_power: 1500, grid_available: true });
  const declared = manifest.scene_actions
    .find((a) => a.key === 'refresh_inverter')
    .outputs.map((o) => o.key);
  assert.deepEqual(Object.keys(outputs).sort(), declared.sort());
  assert.ok(gladys.fake.states.length > 0, 'the values were published too');
});

test('refresh_inverter fails the action when the inverter cannot be read', async () => {
  const gladys = createFakeGladys();
  await assert.rejects(
    SCENE_ACTIONS.refresh_inverter(gladys, { fields: {}, config: normalizeConfig() }),
    /No connection/,
  );
});
