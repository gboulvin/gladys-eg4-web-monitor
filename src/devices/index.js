// -----------------------------------------------------------------------------
// Device registry: the inverter blueprint plus the dispatch helpers.
// Blueprints get the config on every call because the serial number, which
// builds the external id, is a user setting.
// -----------------------------------------------------------------------------

import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { inverter } from './inverter.js';

export const DEVICE_BLUEPRINTS = [inverter];

// Every scene trigger key the devices fire: each one must be declared in the
// manifest `scene_triggers` field (see the tests).
export const SCENE_TRIGGER_KEYS = DEVICE_BLUEPRINTS.flatMap((bp) => bp.sceneTriggers ?? []);

/** Discovery payload: nothing until the user has given a serial number. */
export function buildDiscoveredDevices(gladys, config) {
  if (config.serial_number === '') return [];
  return DEVICE_BLUEPRINTS.map((bp) => bp.buildDevice(gladys, config));
}

export function findBlueprintByDevice(gladys, device, config) {
  if (config.serial_number === '') return undefined;
  return DEVICE_BLUEPRINTS.find((bp) => bp.deviceExternalId(gladys, config) === device.external_id);
}

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

/**
 * `onPoll` dispatcher: route the poll to the owner blueprint, at the interval
 * of the `poll_frequency` config (Gladys polls once a minute at most).
 * Resolves `true` when the device was read, `false` when the poll was skipped.
 */
export function createPoller() {
  const lastReads = new Map();
  return async function pollDevice(gladys, device, config) {
    const blueprint = findBlueprintByDevice(gladys, device, config);
    if (!blueprint || typeof blueprint.onPoll !== 'function') return false;
    const now = Date.now();
    const lastRead = lastReads.get(device.external_id);
    if (
      lastRead !== undefined &&
      now - lastRead < config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await blueprint.onPoll(gladys, config);
    lastReads.set(device.external_id, now);
    return true;
  };
}

/** `publishTransports` payload: effective transport of each device. */
export function buildTransportEntries(gladys, config) {
  if (config.serial_number === '') return [];
  return DEVICE_BLUEPRINTS.filter((bp) => typeof bp.transport === 'function').map((bp) => ({
    external_id: bp.deviceExternalId(gladys, config),
    ...bp.transport(gladys, config),
  }));
}
