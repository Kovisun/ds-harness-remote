import { describe, expect, it, vi } from 'vitest'
import { normalizeRefreshTokenSliding, normalizeRefreshTokenTtlMs } from '../src/config.js'

const DAY = 86400_000

describe('refresh-token lifetime configuration', () => {
  it('defaults to the upstream 30 days', () => {
    expect(normalizeRefreshTokenTtlMs(undefined)).toBe(30 * DAY)
    expect(normalizeRefreshTokenTtlMs('')).toBe(30 * DAY)
  })

  it('accepts a day count and 0 meaning never expires', () => {
    expect(normalizeRefreshTokenTtlMs('3650')).toBe(3650 * DAY)
    expect(normalizeRefreshTokenTtlMs(90)).toBe(90 * DAY)
    expect(normalizeRefreshTokenTtlMs('0')).toBe(0)
  })

  it('rejects nonsense with the documented fallback', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const bad of ['-1', 'soon', '36501', '1.5']) expect(normalizeRefreshTokenTtlMs(bad)).toBe(30 * DAY)
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('reads the sliding switch as a boolean', () => {
    for (const on of ['1', 'true', 'YES', ' on ']) expect(normalizeRefreshTokenSliding(on)).toBe(true)
    for (const off of [undefined, '', '0', 'false', 'nope']) expect(normalizeRefreshTokenSliding(off)).toBe(false)
  })
})
