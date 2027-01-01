import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { generateKeyPair } from '../../../packages/crypto/src/index.js'
import { Store } from '../src/store.js'

const account = 'owner@example.com', password = 'test-only-password'
/** The store uses this stand-in deadline when the lifetime is switched off. */
const NEVER_EXPIRES = 8.64e15
let dir: string, file: string, store: Store | undefined, fixed: Store | undefined, now: number

const descriptor = () => ({
  deviceId: randomUUID(), name: 'test', identityKey: generateKeyPair().publicKey,
  role: 'client' as const, platform: 'linux', clientVersion: '0.7.0',
})

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'refresh-ttl-'))
  file = join(dir, 'state.json')
  now = Date.now()
  vi.spyOn(Date, 'now').mockImplementation(() => now)
})
afterEach(async () => {
  await store?.flush().catch(() => {})
  store = undefined
  await fixed?.flush().catch(() => {})
  fixed = undefined
  vi.restoreAllMocks()
  rmSync(dir, { recursive: true, force: true })
})

describe('refresh-token lifetime', () => {
  it('never expires when the lifetime is off, across rotations and restarts', async () => {
    store = new Store(file, account, password, true, { sliding: true, ttlDays: 0 })
    const d = descriptor()
    const issued = await store.register(d)
    expect(issued.refreshTokenExpiresAt).toBe(NEVER_EXPIRES)

    now += 400 * 86400_000 // 400 days later, far beyond the upstream 30-day window
    const rotated = await store.refresh(d.deviceId, issued.refreshToken)
    expect(rotated.refreshTokenExpiresAt).toBe(NEVER_EXPIRES)

    await store.flush()
    store = new Store(file, account, password, true, { sliding: true, ttlDays: 0 })
    const again = await store.refresh(d.deviceId, rotated.refreshToken)
    expect(again.refreshTokenExpiresAt).toBe(NEVER_EXPIRES)
  })

  it('extends refresh tokens that were stored under the 30-day default', async () => {
    store = new Store(file, account, password)
    const d = descriptor()
    const issued = await store.register(d)
    expect(issued.refreshTokenExpiresAt).toBe(now + 30 * 86400_000)
    await store.flush()

    store = new Store(file, account, password, true, { sliding: true, ttlDays: 0 })
    const state = JSON.parse(readFileSync(file, 'utf8')) as { tokens: Record<string, { kind: string; expires: number }> }
    const refreshRecords = Object.values(state.tokens).filter(record => record.kind === 'refresh')
    expect(refreshRecords.length).toBeGreaterThan(0)
    for (const record of refreshRecords) expect(record.expires).toBe(NEVER_EXPIRES)

    now += 400 * 86400_000
    expect((await store.refresh(d.deviceId, issued.refreshToken)).refreshTokenExpiresAt).toBe(NEVER_EXPIRES)
  })

  it('slides the deadline on rotation only when asked to', async () => {
    store = new Store(file, account, password, true, { sliding: true, ttlDays: 1 })
    const d = descriptor()
    const issued = await store.register(d)
    now += 3600_000
    expect((await store.refresh(d.deviceId, issued.refreshToken)).refreshTokenExpiresAt).toBe(now + 86400_000)

    fixed = new Store(join(dir, 'fixed.json'), account, password, true, { sliding: false, ttlDays: 1 })
    const other = descriptor()
    const plain = await fixed.register(other)
    now += 3600_000
    expect((await fixed.refresh(other.deviceId, plain.refreshToken)).refreshTokenExpiresAt).toBe(plain.refreshTokenExpiresAt)
  })
})
