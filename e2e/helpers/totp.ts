import { createHmac } from 'node:crypto'

const PERIOD_MS = 30_000
// Margin to type and submit the code before the server moves to the next one.
const MIN_REMAINING_MS = 5_000

function decodeBase32(value: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bits = [...value.replace(/=+$/, '')]
    .map((char) => alphabet.indexOf(char).toString(2).padStart(5, '0'))
    .join('')
  const bytes = bits.match(/.{8}/g) ?? []
  return Buffer.from(bytes.map((byte) => parseInt(byte, 2)))
}

/**
 * Current TOTP code (RFC 6238, SHA-1, 6 digits). The backend accepts only the
 * current period, so wait for the next one when this one is about to end.
 */
export async function totpCode(secret: string): Promise<string> {
  const remaining = PERIOD_MS - (Date.now() % PERIOD_MS)
  if (remaining < MIN_REMAINING_MS) {
    await new Promise((resolve) => setTimeout(resolve, remaining))
  }
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / PERIOD_MS)))
  const digest = createHmac('sha1', decodeBase32(secret)).update(counter).digest()
  const offset = digest[digest.length - 1]! & 0x0f
  const value = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000
  return value.toString().padStart(6, '0')
}
