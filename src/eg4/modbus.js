// -----------------------------------------------------------------------------
// Minimal Modbus TCP client (function 0x04, "read input registers"), on
// node:net: the only thing the local mode needs, no extra dependency.
// The inverter is reached through an RS485 -> Ethernet Modbus TCP gateway
// (port 502 by default); the frame builders are pure, so the tests never open
// a socket.
// -----------------------------------------------------------------------------

import net from 'node:net';

export const FUNCTION_READ_INPUT = 0x04;
const MAX_REGISTERS = 125; // Modbus limit for one read.

/** Build a Modbus TCP "read input registers" request frame. */
export function buildReadRequest({ transactionId, unitId, start, count }) {
  if (!Number.isInteger(count) || count < 1 || count > MAX_REGISTERS) {
    throw new RangeError(`Cannot read ${count} registers at once`);
  }
  const frame = Buffer.alloc(12);
  frame.writeUInt16BE(transactionId & 0xffff, 0);
  frame.writeUInt16BE(0, 2); // protocol id
  frame.writeUInt16BE(6, 4); // bytes after this field
  frame.writeUInt8(unitId & 0xff, 6);
  frame.writeUInt8(FUNCTION_READ_INPUT, 7);
  frame.writeUInt16BE(start, 8);
  frame.writeUInt16BE(count, 10);
  return frame;
}

/**
 * Total length of the frame starting `buffer`, or null while the MBAP header
 * is still incomplete.
 */
export function frameLength(buffer) {
  return buffer.length < 6 ? null : 6 + buffer.readUInt16BE(4);
}

/** Decode a complete response frame into an array of 16-bit registers. */
export function parseReadResponse(frame, { transactionId, count }) {
  if (frame.length < 9) {
    throw new Error('Modbus response too short');
  }
  if (frame.readUInt16BE(0) !== (transactionId & 0xffff)) {
    throw new Error('Modbus response does not match the request');
  }
  const code = frame.readUInt8(7);
  if (code === (FUNCTION_READ_INPUT | 0x80)) {
    throw new Error(`Modbus exception ${frame.readUInt8(8)}`);
  }
  if (code !== FUNCTION_READ_INPUT) {
    throw new Error(`Unexpected Modbus function ${code}`);
  }
  const byteCount = frame.readUInt8(8);
  if (byteCount !== count * 2 || frame.length < 9 + byteCount) {
    throw new Error('Modbus response has an unexpected length');
  }
  return Array.from({ length: count }, (_, i) => frame.readUInt16BE(9 + i * 2));
}

let nextTransactionId = 1;

/**
 * Read `count` input registers from `start`.
 * @returns {Promise<number[]>}
 */
export function readInputRegisters(
  { host, port, unitId },
  { start, count },
  { timeoutMs = 5000 } = {},
) {
  return new Promise((resolve, reject) => {
    const transactionId = nextTransactionId++ & 0xffff;
    const request = buildReadRequest({ transactionId, unitId, start, count });
    const socket = net.connect({ host, port });
    let received = Buffer.alloc(0);
    const finish = (err, registers) => {
      socket.destroy();
      if (err) reject(err);
      else resolve(registers);
    };
    socket.setTimeout(timeoutMs, () => finish(new Error('Modbus connection timed out')));
    socket.on('connect', () => socket.write(request));
    socket.on('error', (err) => finish(err));
    socket.on('close', () => finish(new Error('Modbus connection closed')));
    socket.on('data', (chunk) => {
      received = Buffer.concat([received, chunk]);
      const length = frameLength(received);
      if (length !== null && received.length >= length) {
        try {
          finish(null, parseReadResponse(received.subarray(0, length), { transactionId, count }));
        } catch (err) {
          finish(err);
        }
      }
    });
  });
}
