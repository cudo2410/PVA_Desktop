import { describe, it, expect } from 'vitest'
import {
  detectReminderTimingPreset,
  formatReminderOffsetBadge,
  resolveReminderIso
} from './reminderTiming'

describe('reminderTiming utilities', () => {
  const nowMs = Date.parse('2026-11-26T10:00:00.000Z')
  const dueAt2hIso = '2026-11-26T12:00:00.000Z'

  it('tính chính xác thời điểm nhắc cho các mốc Đúng hạn, Trước 15p, Trước 30p và Trước 1h', () => {
    const atDue = resolveReminderIso({
      preset: 'at_due',
      dueAtIso: dueAt2hIso,
      customRemindAtIso: null,
      nowMs
    })
    expect(atDue).toEqual({ remindAtIso: dueAt2hIso, error: null })

    const b15 = resolveReminderIso({
      preset: 'before_15m',
      dueAtIso: dueAt2hIso,
      customRemindAtIso: null,
      nowMs
    })
    expect(b15).toEqual({ remindAtIso: '2026-11-26T11:45:00.000Z', error: null })

    const b30 = resolveReminderIso({
      preset: 'before_30m',
      dueAtIso: dueAt2hIso,
      customRemindAtIso: null,
      nowMs
    })
    expect(b30).toEqual({ remindAtIso: '2026-11-26T11:30:00.000Z', error: null })

    const b60 = resolveReminderIso({
      preset: 'before_60m',
      dueAtIso: dueAt2hIso,
      customRemindAtIso: null,
      nowMs
    })
    expect(b60).toEqual({ remindAtIso: '2026-11-26T11:00:00.000Z', error: null })
  })

  it('hỗ trợ chế độ Tự chọn kể cả khi công việc không đặt hạn dueAt', () => {
    const customIso = '2026-11-26T10:20:00.000Z'
    const res = resolveReminderIso({
      preset: 'custom',
      dueAtIso: null,
      customRemindAtIso: customIso,
      nowMs
    })
    expect(res).toEqual({ remindAtIso: customIso, error: null })
  })

  it('báo lỗi khi chọn mốc tương đối mà chưa chọn hạn công việc', () => {
    const res = resolveReminderIso({
      preset: 'before_15m',
      dueAtIso: null,
      customRemindAtIso: null,
      nowMs
    })
    expect(res.remindAtIso).toBeNull()
    expect(res.error).toContain('chọn hạn công việc')
  })

  it('báo lỗi khi thời điểm trừ lùi hoặc tự chọn rơi vào quá khứ', () => {
    const dueSoon = '2026-11-26T10:10:00.000Z'
    const resOffsetPast = resolveReminderIso({
      preset: 'before_30m',
      dueAtIso: dueSoon,
      customRemindAtIso: null,
      nowMs
    })
    expect(resOffsetPast.remindAtIso).toBeNull()
    expect(resOffsetPast.error).toContain('đã qua')

    const resCustomPast = resolveReminderIso({
      preset: 'custom',
      dueAtIso: null,
      customRemindAtIso: '2026-11-26T09:50:00.000Z',
      nowMs
    })
    expect(resCustomPast.remindAtIso).toBeNull()
    expect(resCustomPast.error).toContain('tương lai')
  })

  it('nhận diện ngược đúng preset khi mở form sửa công việc', () => {
    expect(detectReminderTimingPreset(dueAt2hIso, dueAt2hIso).preset).toBe('at_due')
    expect(detectReminderTimingPreset(dueAt2hIso, '2026-11-26T11:45:00.000Z').preset).toBe(
      'before_15m'
    )
    expect(detectReminderTimingPreset(dueAt2hIso, '2026-11-26T11:30:00.000Z').preset).toBe(
      'before_30m'
    )
    expect(detectReminderTimingPreset(dueAt2hIso, '2026-11-26T11:00:00.000Z').preset).toBe(
      'before_60m'
    )
    expect(detectReminderTimingPreset(dueAt2hIso, '2026-11-26T11:20:00.000Z').preset).toBe('custom')
    expect(detectReminderTimingPreset(null, '2026-11-26T11:20:00.000Z').preset).toBe('custom')
  })

  it('hiển thị đúng nhãn huy hiệu nhắc hẹn', () => {
    expect(formatReminderOffsetBadge(dueAt2hIso, dueAt2hIso)).toBe('Nhắc đúng hạn')
    expect(formatReminderOffsetBadge(dueAt2hIso, '2026-11-26T11:45:00.000Z')).toBe('Nhắc trước 15p')
    expect(formatReminderOffsetBadge(dueAt2hIso, '2026-11-26T11:30:00.000Z')).toBe('Nhắc trước 30p')
    expect(formatReminderOffsetBadge(dueAt2hIso, '2026-11-26T11:00:00.000Z')).toBe('Nhắc trước 1h')
    expect(formatReminderOffsetBadge(null, '2026-11-26T11:20:00.000Z')).toMatch(/\d{2}:\d{2} · /)
  })
})
