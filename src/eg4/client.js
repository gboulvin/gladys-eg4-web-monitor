// -----------------------------------------------------------------------------
// Pick the channel to read the inverter: local (Modbus TCP) and/or cloud,
// following the user's "prefer the local connection" choice, and falling back
// to the other channel when the preferred one fails.
// -----------------------------------------------------------------------------

import { hasCloud, hasLocal } from '../config.js';
import { readLocal } from './local.js';
import { createCloudClient } from './cloud.js';

const cloud = createCloudClient();

/**
 * Read the inverter. Resolves `{ reading, source, fellBack }`; rejects with
 * the last error when no configured channel answers.
 * `fellBack` is true when the preferred channel failed and the other served.
 */
export async function readInverter(config, { local = readLocal, remote = cloud.read } = {}) {
  const channels = [];
  if (hasLocal(config)) channels.push(['local', () => local(config)]);
  if (hasCloud(config)) channels.push(['cloud', () => remote(config)]);
  if (channels.length === 0) {
    throw new Error('No connection configured: fill in the local address or the cloud account');
  }
  if (!config.GLADYS_PREFER_LOCAL) channels.reverse();

  let lastError;
  for (const [index, [source, run]] of channels.entries()) {
    try {
      return { reading: await run(), source, fellBack: index > 0 };
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}
