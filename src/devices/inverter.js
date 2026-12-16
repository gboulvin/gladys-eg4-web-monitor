// -----------------------------------------------------------------------------
// Device type: HYBRID INVERTER (EG4 / Luxpower).
//
// One device per inverter serial number, polled. Each poll reads the inverter
// (local Modbus first when preferred, cloud otherwise, see src/eg4/client.js),
// publishes the changed values and fires the scene events:
//   - battery_low         the battery level crosses the configured threshold;
//   - grid_status_changed the utility is lost or restored;
//   - inverter_fault      the inverter reports a new fault code.
// Events fire on TRANSITIONS only (never one per poll), and never on the very
// first reading after a start: that one has nothing to compare with.
// -----------------------------------------------------------------------------

import {
  createLogger,
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
  DEVICE_TRANSPORTS,
} from '@gladysassistant/integration-sdk';
import { hasLocal } from '../config.js';
import { readInverter } from '../eg4/client.js';

const DEVICE_TYPE = 'inverter';
const logger = createLogger({ name: DEVICE_TYPE });

export const BATTERY_LOW_TRIGGER = 'battery_low';
export const GRID_STATUS_TRIGGER = 'grid_status_changed';
export const INVERTER_FAULT_TRIGGER = 'inverter_fault';

// Feature keys: part of the external ids, forever.
export const FEATURE = {
  PV_POWER: 'pv-power',
  ENERGY_TODAY: 'energy-today',
  BATTERY_LEVEL: 'battery-level',
  BATTERY_VOLTAGE: 'battery-voltage',
  BATTERY_CHARGE: 'battery-charge-power',
  BATTERY_DISCHARGE: 'battery-discharge-power',
  GRID_IMPORT: 'grid-import-power',
  GRID_EXPORT: 'grid-export-power',
  GRID_VOLTAGE: 'grid-voltage',
  HOME_POWER: 'home-power',
  TEMPERATURE: 'temperature',
};

const HEARTBEAT_MS = 30 * 60 * 1000;

// Last known state, shared by the poll, the scene action and the widget.
const state = {
  reading: null,
  source: null, // 'local' | 'cloud' | null while nothing was read
  fellBack: false,
  failed: false,
  lastError: null,
};

/** Forget everything (tests, and a serial number change). */
export function resetInverterState() {
  Object.assign(state, {
    reading: null,
    source: null,
    fellBack: false,
    failed: false,
    lastError: null,
  });
}

export const getInverterState = () => ({ ...state });

const sensor = (name, key, ids, spec) => ({
  name,
  external_id: ids.feature(key),
  read_only: true,
  has_feedback: false,
  keep_history: true,
  ...spec,
});

const { ENERGY_SENSOR, ENERGY_PRODUCTION_SENSOR, GRID_SENSOR, HOME_OUTPUT_SENSOR } =
  DEVICE_FEATURE_TYPES;
const { BATTERY_STORAGE } = DEVICE_FEATURE_TYPES;
const CAT = DEVICE_FEATURE_CATEGORIES;
const UNIT = DEVICE_FEATURE_UNITS;
const KW_MAX = 30000; // W, generous for a residential hybrid inverter.

/** Which published value each feature takes from a reading. */
const VALUE_OF = {
  [FEATURE.PV_POWER]: (r) => r.pvPower,
  [FEATURE.ENERGY_TODAY]: (r) => r.energyToday,
  [FEATURE.BATTERY_LEVEL]: (r) => r.batteryLevel,
  [FEATURE.BATTERY_VOLTAGE]: (r) => r.batteryVoltage,
  [FEATURE.BATTERY_CHARGE]: (r) => r.batteryChargePower,
  [FEATURE.BATTERY_DISCHARGE]: (r) => r.batteryDischargePower,
  [FEATURE.GRID_IMPORT]: (r) => r.gridImportPower,
  [FEATURE.GRID_EXPORT]: (r) => r.gridExportPower,
  [FEATURE.GRID_VOLTAGE]: (r) => r.gridVoltage,
  [FEATURE.HOME_POWER]: (r) => r.homePower,
  [FEATURE.TEMPERATURE]: (r) => r.temperature,
};

export const inverter = {
  key: DEVICE_TYPE,

  sceneTriggers: [BATTERY_LOW_TRIGGER, GRID_STATUS_TRIGGER, INVERTER_FAULT_TRIGGER],

  // The serial number is the platform id: the label of the device can change,
  // the serial cannot.
  deviceExternalId(gladys, config) {
    return gladys.externalIds(DEVICE_TYPE, config.serial_number).device;
  },

  buildDevice(gladys, config) {
    const ids = gladys.externalIds(DEVICE_TYPE, config.serial_number);
    return {
      name: `EG4 inverter ${config.serial_number}`,
      external_id: ids.device,
      should_poll: true,
      poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
      features: [
        sensor('Solar power', FEATURE.PV_POWER, ids, {
          category: CAT.ENERGY_PRODUCTION_SENSOR,
          type: ENERGY_PRODUCTION_SENSOR.POWER,
          unit: UNIT.WATT,
          min: 0,
          max: KW_MAX,
        }),
        sensor('Solar energy today', FEATURE.ENERGY_TODAY, ids, {
          category: CAT.ENERGY_PRODUCTION_SENSOR,
          type: ENERGY_PRODUCTION_SENSOR.DAILY_PRODUCTION,
          unit: UNIT.KILOWATT_HOUR,
          min: 0,
          max: 1000,
        }),
        sensor('Battery level', FEATURE.BATTERY_LEVEL, ids, {
          category: CAT.BATTERY_STORAGE,
          type: BATTERY_STORAGE.BATTERY_LEVEL,
          unit: UNIT.PERCENT,
          min: 0,
          max: 100,
        }),
        sensor('Battery voltage', FEATURE.BATTERY_VOLTAGE, ids, {
          category: CAT.ENERGY_SENSOR,
          type: ENERGY_SENSOR.VOLTAGE,
          unit: UNIT.VOLT,
          min: 0,
          max: 1000,
        }),
        sensor('Battery charge power', FEATURE.BATTERY_CHARGE, ids, {
          category: CAT.BATTERY_STORAGE,
          type: BATTERY_STORAGE.CHARGE_POWER,
          unit: UNIT.WATT,
          min: 0,
          max: KW_MAX,
        }),
        sensor('Battery discharge power', FEATURE.BATTERY_DISCHARGE, ids, {
          category: CAT.BATTERY_STORAGE,
          type: BATTERY_STORAGE.DISCHARGE_POWER,
          unit: UNIT.WATT,
          min: 0,
          max: KW_MAX,
        }),
        sensor('Grid import power', FEATURE.GRID_IMPORT, ids, {
          category: CAT.GRID_SENSOR,
          type: GRID_SENSOR.INPUT_POWER,
          unit: UNIT.WATT,
          min: 0,
          max: KW_MAX,
        }),
        sensor('Grid export power', FEATURE.GRID_EXPORT, ids, {
          category: CAT.GRID_SENSOR,
          type: GRID_SENSOR.OUTPUT_POWER,
          unit: UNIT.WATT,
          min: 0,
          max: KW_MAX,
        }),
        sensor('Grid voltage', FEATURE.GRID_VOLTAGE, ids, {
          category: CAT.ENERGY_SENSOR,
          type: ENERGY_SENSOR.VOLTAGE,
          unit: UNIT.VOLT,
          min: 0,
          max: 1000,
        }),
        sensor('Home consumption', FEATURE.HOME_POWER, ids, {
          category: CAT.HOME_OUTPUT_SENSOR,
          type: HOME_OUTPUT_SENSOR.POWER,
          unit: UNIT.WATT,
          min: 0,
          max: KW_MAX,
        }),
        sensor('Inverter temperature', FEATURE.TEMPERATURE, ids, {
          category: CAT.TEMPERATURE_SENSOR,
          type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
          unit: UNIT.CELSIUS,
          min: -40,
          max: 150,
        }),
      ],
    };
  },

  // The channel ACTUALLY used by the last read. Local preferred but served by
  // the cloud is flagged degraded, with the reason in the tooltip.
  transport(gladys, config) {
    if (state.failed) {
      return { transport: DEVICE_TRANSPORTS.UNREACHABLE };
    }
    const source =
      state.source ?? (hasLocal(config) && config.GLADYS_PREFER_LOCAL ? 'local' : 'cloud');
    if (source === 'cloud' && state.fellBack) {
      return {
        transport: DEVICE_TRANSPORTS.CLOUD,
        degraded: true,
        message: {
          en: 'Local connection failed, falling back to the cloud.',
          fr: 'Connexion locale en échec, bascule sur le cloud.',
          de: 'Lokale Verbindung fehlgeschlagen, Wechsel zur Cloud.',
          es: 'Conexión local fallida, se usa la nube.',
        },
      };
    }
    return { transport: source === 'local' ? DEVICE_TRANSPORTS.LOCAL : DEVICE_TRANSPORTS.CLOUD };
  },

  async onPoll(gladys, config) {
    await pollInverter(gladys, config);
  },
};

/**
 * Read the inverter, publish the changed values and fire the transitions.
 * Resolves the reading; a failure marks the device unreachable and rethrows
 * (the next poll retries).
 */
export async function pollInverter(gladys, config, deps) {
  let result;
  try {
    result = await readInverter(config, deps);
  } catch (err) {
    state.failed = true;
    state.lastError = err.message;
    logger.error(`Inverter read failed: ${err.message}`);
    throw err;
  }
  const { reading, source, fellBack } = result;
  const previous = state.reading;
  Object.assign(state, { reading, source, fellBack, failed: false, lastError: null });

  const ids = gladys.externalIds(DEVICE_TYPE, config.serial_number);
  await gladys.publishChangedStates(
    Object.entries(VALUE_OF).map(([key, pick]) => ({
      device_feature_external_id: ids.feature(key),
      state: pick(reading),
    })),
    { heartbeat: HEARTBEAT_MS },
  );
  await fireTransitions(gladys, ids.device, config, previous, reading);
  logger.info(
    `Inverter read over ${source}: battery ${reading.batteryLevel}%, PV ${reading.pvPower} W`,
  );
  return reading;
}

async function fireTransitions(gladys, device, config, previous, reading) {
  if (!previous) return;
  const threshold = config.low_battery_threshold;
  if (previous.batteryLevel >= threshold && reading.batteryLevel < threshold) {
    await gladys.publishSceneEvent(BATTERY_LOW_TRIGGER, {
      device,
      battery_level: reading.batteryLevel,
    });
  }
  if (previous.gridAvailable !== reading.gridAvailable) {
    await gladys.publishSceneEvent(GRID_STATUS_TRIGGER, {
      device,
      status: reading.gridAvailable ? 'restored' : 'lost',
    });
  }
  if (reading.faultCode !== 0 && reading.faultCode !== previous.faultCode) {
    await gladys.publishSceneEvent(INVERTER_FAULT_TRIGGER, {
      device,
      fault_code: reading.faultCode,
    });
  }
}
