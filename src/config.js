// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user from the manifest
// `config_schema`. This module only provides defaults and normalizes the
// received object, so the rest of the code never deals with `undefined`.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (checked by test/manifest.test.js).
export const DEFAULT_CONFIG = {
  serial_number: '',
  local_host: '',
  local_port: 502,
  local_unit_id: 1,
  cloud_region: 'us',
  cloud_username: '',
  cloud_password: '',
  // Seconds between two reads. Gladys polls at most once a minute: slower
  // intervals are applied by skipping polls (see createPoller).
  poll_frequency: 60,
  low_battery_threshold: 20,
  // Reserved key (NOT in config_schema): shown by Gladys because the manifest
  // declares both transports. Defaults to true.
  GLADYS_PREFER_LOCAL: true,
};

// Cloud portals of the EG4 / Luxpower family, by `cloud_region` option value.
export const CLOUD_REGIONS = {
  us: 'https://monitor.eg4electronics.com',
  eu: 'https://eu.luxpowertek.com',
  us_luxpower: 'https://us.luxpowertek.com',
};

const text = (value, fallback) => (typeof value === 'string' ? value.trim() : fallback);
const number = (value, fallback) => {
  const parsed = Number(value ?? fallback);
  return Number.isFinite(parsed) ? parsed : fallback;
};

/**
 * Merge the user config with the defaults and force the types (a form can
 * send numbers as strings).
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  return {
    ...DEFAULT_CONFIG,
    serial_number: text(raw.serial_number, DEFAULT_CONFIG.serial_number),
    local_host: text(raw.local_host, DEFAULT_CONFIG.local_host),
    local_port: number(raw.local_port, DEFAULT_CONFIG.local_port),
    local_unit_id: number(raw.local_unit_id, DEFAULT_CONFIG.local_unit_id),
    cloud_region:
      raw.cloud_region in CLOUD_REGIONS ? raw.cloud_region : DEFAULT_CONFIG.cloud_region,
    cloud_username: text(raw.cloud_username, DEFAULT_CONFIG.cloud_username),
    // A password is kept as typed: no trimming.
    cloud_password: typeof raw.cloud_password === 'string' ? raw.cloud_password : '',
    poll_frequency: number(raw.poll_frequency, DEFAULT_CONFIG.poll_frequency),
    low_battery_threshold: number(raw.low_battery_threshold, DEFAULT_CONFIG.low_battery_threshold),
    GLADYS_PREFER_LOCAL: raw.GLADYS_PREFER_LOCAL !== false,
  };
}

export const hasLocal = (config) => config.local_host !== '';
export const hasCloud = (config) => config.cloud_username !== '' && config.cloud_password !== '';
