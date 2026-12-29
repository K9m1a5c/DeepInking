export const isMp3 = (bytes: Uint8Array) =>
  (bytes[0] === 73 && bytes[1] === 68 && bytes[2] === 51) ||
  (bytes[0] === 255 && (bytes[1] & 0xe0) === 0xe0 && (bytes[1] & 6) !== 0)
