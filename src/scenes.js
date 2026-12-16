// -----------------------------------------------------------------------------
// Scene actions, declared in the manifest `scene_actions` and registered by
// index.js. Scene TRIGGERS are fired by the inverter (src/devices/inverter.js).
// Throwing fails this action only; the outputs are scalars declared in the
// manifest. Never fire a scene event as a consequence of an action: a scene
// bound to it would loop.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { pollInverter } from './devices/inverter.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  // Read the inverter now instead of waiting for the next poll.
  // `deps` swaps the channels in the tests (never set in production).
  async refresh_inverter(gladys, { config, deps }) {
    logger.info('Scene action refresh_inverter');
    const reading = await pollInverter(gladys, config, deps);
    return {
      battery_level: reading.batteryLevel,
      solar_power: reading.pvPower,
      grid_available: reading.gridAvailable,
    };
  },
};
