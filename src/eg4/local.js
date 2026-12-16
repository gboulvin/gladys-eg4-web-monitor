// -----------------------------------------------------------------------------
// Local mode: read the inverter input registers over Modbus TCP.
//
// Register map of the Luxpower / EG4 hybrid inverters (input registers):
//   0 status, 1-3 PV1-3 voltage (0.1 V), 4 battery voltage (0.1 V),
//   5 SOC (low byte, %) and SOH (high byte, %), 6 fault code,
//   7-9 PV1-3 power (W), 10 charge power (W), 11 discharge power (W),
//   12 grid voltage R (0.1 V), 16 inverter power (W), 17 rectifier power (W),
//   24 EPS power (W), 26 power to grid (W), 27 power from grid (W),
//   28-30 PV1-3 energy today (0.1 kWh), 64 inner temperature (°C).
// -----------------------------------------------------------------------------

import { readInputRegisters } from './modbus.js';

export const REGISTER_COUNT = 65;

// Below this grid voltage the utility is considered lost.
const GRID_PRESENT_MIN_VOLTS = 50;

/** Decode the 65 first input registers into the normalized reading. */
export function decodeRegisters(regs) {
  if (!Array.isArray(regs) || regs.length < REGISTER_COUNT) {
    throw new Error('Not enough registers to decode');
  }
  const gridVoltage = regs[12] / 10;
  const pvPower = regs[7] + regs[8] + regs[9];
  const toGrid = regs[26];
  const fromGrid = regs[27];
  return {
    pvPower,
    batteryLevel: regs[5] & 0xff,
    batteryVoltage: regs[4] / 10,
    batteryChargePower: regs[10],
    batteryDischargePower: regs[11],
    gridImportPower: fromGrid,
    gridExportPower: toGrid,
    gridVoltage,
    gridAvailable: gridVoltage >= GRID_PRESENT_MIN_VOLTS,
    // Same balance as the Home Assistant integration: what the inverter
    // outputs, minus what it takes back from the grid, plus the grid import.
    homePower: Math.max(0, regs[16] - regs[17] + fromGrid),
    temperature: regs[64],
    energyToday: (regs[28] + regs[29] + regs[30]) / 10,
    faultCode: regs[6],
  };
}

/** Read the inverter through its Modbus TCP gateway. */
export async function readLocal(config, { read = readInputRegisters } = {}) {
  const registers = await read(
    { host: config.local_host, port: config.local_port, unitId: config.local_unit_id },
    { start: 0, count: REGISTER_COUNT },
  );
  return decodeRegisters(registers);
}
