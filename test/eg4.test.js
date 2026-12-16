import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { buildReadRequest, parseReadResponse, readInputRegisters } from '../src/eg4/modbus.js';
import { REGISTER_COUNT, decodeRegisters, readLocal } from '../src/eg4/local.js';
import { createCloudClient, decodeCloud } from '../src/eg4/cloud.js';
import { readInverter } from '../src/eg4/client.js';
import { normalizeConfig } from '../src/config.js';

function sampleRegisters(overrides = {}) {
  const regs = new Array(REGISTER_COUNT).fill(0);
  Object.assign(regs, {
    4: 532, // 53.2 V
    5: (98 << 8) | 76, // SOH 98, SOC 76
    7: 1200,
    8: 800,
    9: 0,
    10: 500,
    11: 0,
    12: 2401, // 240.1 V
    16: 900,
    17: 0,
    26: 300,
    27: 40,
    28: 35,
    29: 20,
    30: 0,
    64: 41,
  });
  return Object.assign(regs, overrides);
}

test('buildReadRequest writes a valid Modbus TCP frame', () => {
  const frame = buildReadRequest({ transactionId: 7, unitId: 1, start: 0, count: 65 });
  assert.deepEqual([...frame], [0, 7, 0, 0, 0, 6, 1, 4, 0, 0, 0, 65]);
  assert.throws(() => buildReadRequest({ transactionId: 1, unitId: 1, start: 0, count: 200 }));
});

function responseFrame(transactionId, registers) {
  const frame = Buffer.alloc(9 + registers.length * 2);
  frame.writeUInt16BE(transactionId, 0);
  frame.writeUInt16BE(3 + registers.length * 2, 4);
  frame.writeUInt8(1, 6);
  frame.writeUInt8(4, 7);
  frame.writeUInt8(registers.length * 2, 8);
  registers.forEach((r, i) => frame.writeUInt16BE(r, 9 + i * 2));
  return frame;
}

test('parseReadResponse decodes registers and rejects bad frames', () => {
  const frame = responseFrame(3, [10, 20]);
  assert.deepEqual(parseReadResponse(frame, { transactionId: 3, count: 2 }), [10, 20]);
  assert.throws(() => parseReadResponse(frame, { transactionId: 4, count: 2 }), /match/);
  assert.throws(() => parseReadResponse(frame, { transactionId: 3, count: 3 }), /length/);
  const exception = Buffer.from([0, 3, 0, 0, 0, 3, 1, 0x84, 2]);
  assert.throws(() => parseReadResponse(exception, { transactionId: 3, count: 2 }), /exception 2/);
});

test('readInputRegisters talks to a Modbus TCP server', async () => {
  const regs = sampleRegisters();
  const server = net.createServer((socket) => {
    socket.on('data', (request) => {
      // Answer in two chunks: the client must reassemble the frame.
      const frame = responseFrame(request.readUInt16BE(0), regs);
      socket.write(frame.subarray(0, 5));
      setTimeout(() => socket.write(frame.subarray(5)), 10);
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const read = await readInputRegisters(
      { host: '127.0.0.1', port: server.address().port, unitId: 1 },
      { start: 0, count: REGISTER_COUNT },
    );
    assert.deepEqual(read, regs);
  } finally {
    server.close();
  }
});

test('readInputRegisters rejects when nobody listens', async () => {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  await assert.rejects(
    readInputRegisters({ host: '127.0.0.1', port, unitId: 1 }, { start: 0, count: 1 }),
  );
});

test('decodeRegisters maps the register map to the reading', () => {
  const reading = decodeRegisters(sampleRegisters());
  assert.equal(reading.batteryLevel, 76, 'SOC is the low byte');
  assert.equal(reading.batteryVoltage, 53.2);
  assert.equal(reading.pvPower, 2000);
  assert.equal(reading.gridVoltage, 240.1);
  assert.equal(reading.gridAvailable, true);
  assert.equal(reading.gridImportPower, 40);
  assert.equal(reading.gridExportPower, 300);
  assert.equal(reading.homePower, 940);
  assert.equal(reading.energyToday, 5.5);
  assert.equal(reading.temperature, 41);
  assert.equal(reading.faultCode, 0);
  assert.equal(decodeRegisters(sampleRegisters({ 12: 0 })).gridAvailable, false);
  assert.throws(() => decodeRegisters([1, 2, 3]));
});

test('readLocal reads from the configured gateway', async () => {
  let target;
  const reading = await readLocal(
    normalizeConfig({ local_host: 'gw', local_port: 1502, local_unit_id: 3 }),
    {
      read: async (...args) => {
        target = args;
        return sampleRegisters();
      },
    },
  );
  assert.deepEqual(target[0], { host: 'gw', port: 1502, unitId: 3 });
  assert.equal(reading.batteryLevel, 76);
});

const RUNTIME = {
  soc: 55,
  vBat: 520,
  ppv: 1500,
  pCharge: 0,
  pDisCharge: 200,
  pToUser: 0,
  pToGrid: 100,
  vacr: 2300,
  pinv: 1300,
  prec: 0,
  tinner: 38,
  faultCode: 0,
};

test('decodeCloud maps the portal answer to the reading', () => {
  const reading = decodeCloud(RUNTIME, { todayYielding: 123 });
  assert.equal(reading.batteryLevel, 55);
  assert.equal(reading.batteryVoltage, 52);
  assert.equal(reading.gridVoltage, 230);
  assert.equal(reading.homePower, 1300);
  assert.equal(reading.energyToday, 12.3);
  assert.equal(decodeCloud({}).batteryLevel, 0, 'missing fields read as 0');
});

function fakePortal({ loginOk = true, expireOnce = false } = {}) {
  const calls = [];
  let expired = expireOnce;
  const fetchImpl = async (url, init) => {
    const path = new URL(url).pathname;
    calls.push({ path, cookie: init.headers.Cookie, body: init.body });
    const json = (data, headers = []) => ({
      ok: true,
      json: async () => data,
      headers: { getSetCookie: () => headers },
    });
    if (path.endsWith('/login')) return json({ success: loginOk }, ['JSESSIONID=abc; Path=/']);
    if (expired) {
      expired = false;
      return json({ success: false });
    }
    if (path.endsWith('getInverterRuntime')) return json({ success: true, ...RUNTIME });
    return json({ success: true, todayYielding: 50 });
  };
  return { fetchImpl, calls };
}

const cloudConfig = normalizeConfig({
  serial_number: '4512345678',
  cloud_username: 'me',
  cloud_password: 'pw',
});

test('the cloud client logs in once and reuses the session cookie', async () => {
  const portal = fakePortal();
  const client = createCloudClient({ fetchImpl: portal.fetchImpl });
  await client.read(cloudConfig);
  await client.read(cloudConfig);
  assert.equal(portal.calls.filter((c) => c.path.endsWith('/login')).length, 1);
  assert.ok(portal.calls.some((c) => c.cookie === 'JSESSIONID=abc'));
  assert.match(portal.calls.at(-1).body, /serialNum=4512345678/);
});

test('the cloud client logs in again when the session expired', async () => {
  const portal = fakePortal({ expireOnce: true });
  const client = createCloudClient({ fetchImpl: portal.fetchImpl });
  await client.read(cloudConfig);
  const first = await client.read(cloudConfig);
  assert.equal(first.batteryLevel, 55);
  assert.equal(portal.calls.filter((c) => c.path.endsWith('/login')).length, 2);
});

test('a refused login fails with a message that never holds the password', async () => {
  const client = createCloudClient({ fetchImpl: fakePortal({ loginOk: false }).fetchImpl });
  await assert.rejects(client.read(cloudConfig), (err) => {
    assert.match(err.message, /login refused/);
    assert.ok(!err.message.includes('pw'));
    return true;
  });
});

test('readInverter follows the preference and falls back to the other channel', async () => {
  const local = async () => ({ batteryLevel: 1 });
  const remote = async () => ({ batteryLevel: 2 });
  const failing = async () => {
    throw new Error('down');
  };
  const both = { local_host: 'gw', cloud_username: 'a', cloud_password: 'b' };

  let result = await readInverter(normalizeConfig(both), { local, remote });
  assert.deepEqual([result.source, result.fellBack], ['local', false]);

  result = await readInverter(normalizeConfig({ ...both, GLADYS_PREFER_LOCAL: false }), {
    local,
    remote,
  });
  assert.deepEqual([result.source, result.fellBack], ['cloud', false]);

  result = await readInverter(normalizeConfig(both), { local: failing, remote });
  assert.deepEqual([result.source, result.fellBack], ['cloud', true]);

  await assert.rejects(
    readInverter(normalizeConfig(both), { local: failing, remote: failing }),
    /down/,
  );
  await assert.rejects(readInverter(normalizeConfig(), { local, remote }), /No connection/);
});
