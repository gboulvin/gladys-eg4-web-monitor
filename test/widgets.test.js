import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildDiscoveredDevices } from '../src/devices/index.js';
import { pollInverter, resetInverterState } from '../src/devices/inverter.js';
import { INVERTER_STATUS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { normalizeConfig } from '../src/config.js';

const gladys = createFakeGladys();
const config = normalizeConfig({ serial_number: '4512345678', local_host: 'gw' });
const widget = WIDGETS[INVERTER_STATUS_WIDGET];
const READING = {
  pvPower: 0,
  energyToday: 0,
  batteryLevel: 50,
  batteryVoltage: 50,
  batteryChargePower: 0,
  batteryDischargePower: 0,
  gridImportPower: 0,
  gridExportPower: 0,
  gridVoltage: 0,
  gridAvailable: false,
  homePower: 0,
  temperature: 20,
  faultCode: 12,
};

const getContent = (cfg = config) =>
  widget.get(gladys, { settings: {}, language: 'en', units: 'metric', config: cfg });

beforeEach(() => resetInverterState());

test('the widget content is rendered exactly as sent, before and after a reading', async () => {
  assert.deepEqual(validateWidgetContent(await getContent()), []);
  await pollInverter(gladys, config, { local: async () => READING });
  const content = await getContent();
  assert.deepEqual(validateWidgetContent(content), []);
  const status = content.components.find((c) => c.type === 'status');
  const colors = status.items.map((item) => item.color);
  assert.ok(colors.includes('danger'), 'grid lost and fault are shown in red');
});

test('without a serial number the widget explains what to do', async () => {
  const content = await getContent(normalizeConfig());
  assert.deepEqual(validateWidgetContent(content), []);
  assert.equal(content.components[0].type, 'text');
});

test('the live tiles reference features the integration publishes', async () => {
  const featureIds = new Set(
    buildDiscoveredDevices(gladys, config).flatMap((d) => d.features.map((f) => f.external_id)),
  );
  const tiles = (await getContent()).components.filter((c) => c.device_feature);
  assert.ok(tiles.length >= 3);
  for (const tile of tiles) {
    assert.ok(featureIds.has(tile.device_feature), `unknown feature ${tile.device_feature}`);
  }
});

test('the refresh button reads the inverter and answers a short toast', async () => {
  const buttons = (await getContent()).components.filter((c) => c.type === 'button');
  assert.equal(buttons.length, 1);
  const message = await widget.action(gladys, {
    actionKey: buttons[0].action.key,
    params: buttons[0].action.params ?? {},
    settings: {},
    config,
    deps: { local: async () => READING },
  });
  assert.ok(message.en && message.en.length <= 200);
});

test('an unknown widget action fails, so the user sees the error', async () => {
  await assert.rejects(
    widget.action(gladys, { actionKey: 'unknown', params: {}, settings: {}, config }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const fresh = createFakeGladys();
  refreshWidgets(fresh);
  assert.deepEqual(fresh.fake.widgetRefreshes, Object.keys(WIDGETS));
});
