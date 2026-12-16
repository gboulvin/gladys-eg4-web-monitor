// -----------------------------------------------------------------------------
// Cloud mode: the EG4 / Luxpower monitoring portal (same web API as the
// monitor.eg4electronics.com site). The session cookie is cached and renewed
// when the portal answers that it expired. Nothing sensitive is ever logged.
// -----------------------------------------------------------------------------

import { CLOUD_REGIONS } from '../config.js';

const GRID_PRESENT_MIN_VOLTS = 50;

/** Form body of a portal call. */
const form = (fields) => new URLSearchParams(fields).toString();

/** Decode the `getInverterRuntime` + `getInverterEnergyInfo` answers. */
export function decodeCloud(runtime, energy = {}) {
  const num = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);
  // The portal sends voltages in 0.1 V and energies in 0.1 kWh.
  const gridVoltage = num(runtime.vacr) / 10;
  return {
    pvPower: num(runtime.ppv),
    batteryLevel: num(runtime.soc),
    batteryVoltage: num(runtime.vBat) / 10,
    batteryChargePower: num(runtime.pCharge),
    batteryDischargePower: num(runtime.pDisCharge),
    gridImportPower: num(runtime.pToUser),
    gridExportPower: num(runtime.pToGrid),
    gridVoltage,
    gridAvailable: gridVoltage >= GRID_PRESENT_MIN_VOLTS,
    homePower: Math.max(0, num(runtime.pinv) - num(runtime.prec) + num(runtime.pToUser)),
    temperature: num(runtime.tinner),
    energyToday: num(energy.todayYielding) / 10,
    faultCode: num(runtime.faultCode),
  };
}

export function createCloudClient({ fetchImpl = fetch } = {}) {
  let session = null; // { base, cookie, user }

  async function call(base, path, body, cookie) {
    const response = await fetchImpl(`${base}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: form(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new Error(`EG4 cloud answered HTTP ${response.status}`);
    }
    return response;
  }

  async function login(config) {
    const base = CLOUD_REGIONS[config.cloud_region];
    const response = await call(base, '/WManage/api/login', {
      account: config.cloud_username,
      password: config.cloud_password,
    });
    const answer = await response.json();
    if (answer.success === false) {
      throw new Error('EG4 cloud login refused: check the account and password');
    }
    const cookies = response.headers.getSetCookie?.() ?? [];
    const cookie = cookies.map((c) => c.split(';')[0]).join('; ');
    session = { base, cookie, user: config.cloud_username };
    return session;
  }

  async function post(config, path, body) {
    const base = CLOUD_REGIONS[config.cloud_region];
    if (!session || session.base !== base || session.user !== config.cloud_username) {
      await login(config);
    }
    const response = await call(session.base, path, body, session.cookie);
    const answer = await response.json();
    // An expired session is answered as a failure carrying no data: log in
    // again once, then retry.
    if (answer.success === false) {
      session = null;
      await login(config);
      const retry = await call(session.base, path, body, session.cookie);
      return retry.json();
    }
    return answer;
  }

  return {
    async read(config) {
      const body = { serialNum: config.serial_number };
      const runtime = await post(config, '/WManage/api/inverter/getInverterRuntime', body);
      if (runtime.success === false) {
        throw new Error('EG4 cloud refused the runtime request');
      }
      const energy = await post(config, '/WManage/api/inverter/getInverterEnergyInfo', body).catch(
        () => ({}),
      );
      return decodeCloud(runtime, energy);
    },
    reset() {
      session = null;
    },
  };
}
