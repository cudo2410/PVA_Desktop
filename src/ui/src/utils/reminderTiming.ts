export type ReminderTimingPreset = 'at_due' | 'before_15m' | 'before_30m' | 'before_60m' | 'custom'

export interface ReminderTimingOption {
  value: ReminderTimingPreset
  label: string
  offsetMinutes: number | null
}

export const REMINDER_TIMING_OPTIONS: readonly ReminderTimingOption[] = [
  { value: 'at_due', label: 'Đúng hạn', offsetMinutes: 0 },
  { value: 'before_15m', label: 'Trước 15p', offsetMinutes: 15 },
  { value: 'before_30m', label: 'Trước 30p', offsetMinutes: 30 },
  { value: 'before_60m', label: 'Trước 1h', offsetMinutes: 60 },
  { value: 'custom', label: 'Tự chọn', offsetMinutes: null }
]

export interface ResolveReminderIsoParams {
  preset: ReminderTimingPreset
  dueAtIso: string | null
  customRemindAtIso: string | null
  nowMs?: number
}

export interface ResolveReminderIsoResult {
  remindAtIso: string | null
  error: string | null
}

function getOffsetMinutes(preset: ReminderTimingPreset): number | null {
  const found = REMINDER_TIMING_OPTIONS.find((item) => item.value === preset)
  return found ? found.offsetMinutes : null
}

export function resolveReminderIso({
  preset,
  dueAtIso,
  customRemindAtIso,
  nowMs
}: ResolveReminderIsoParams): ResolveReminderIsoResult {
  const currentNow = nowMs ?? Date.now()

  if (preset === 'custom') {
    if (!customRemindAtIso) {
      return {
        remindAtIso: null,
        error: 'Vui lòng chọn ngày giờ nhắc hẹn cụ thể.'
      }
    }
    const parsedCustom = Date.parse(customRemindAtIso)
    if (Number.isNaN(parsedCustom) || parsedCustom <= currentNow) {
      return {
        remindAtIso: null,
        error: 'Thời điểm nhắc hẹn tự chọn phải ở tương lai.'
      }
    }
    return {
      remindAtIso: new Date(parsedCustom).toISOString(),
      error: null
    }
  }

  if (!dueAtIso) {
    return {
      remindAtIso: null,
      error: 'Vui lòng chọn hạn công việc trước hoặc chuyển sang mục "Tự chọn" giờ nhắc.'
    }
  }

  const parsedDue = Date.parse(dueAtIso)
  if (Number.isNaN(parsedDue)) {
    return {
      remindAtIso: null,
      error: 'Thời hạn công việc không hợp lệ.'
    }
  }

  const offsetMinutes = getOffsetMinutes(preset) ?? 0
  const targetMs = parsedDue - offsetMinutes * 60_000

  if (targetMs <= currentNow) {
    return {
      remindAtIso: null,
      error:
        offsetMinutes === 0
          ? 'Thời điểm nhắc đúng hạn phải ở tương lai.'
          : 'Thời điểm nhắc trước hạn đã qua. Vui lòng chọn mốc gần hơn hoặc Tự chọn giờ nhắc.'
    }
  }

  return {
    remindAtIso: new Date(targetMs).toISOString(),
    error: null
  }
}

export function detectReminderTimingPreset(
  dueAtIso: string | null,
  remindAtIso: string | null
): { preset: ReminderTimingPreset; customRemindAtIso: string | null } {
  if (!remindAtIso) {
    return { preset: 'at_due', customRemindAtIso: null }
  }
  if (!dueAtIso) {
    return { preset: 'custom', customRemindAtIso: remindAtIso }
  }

  const dueMs = Date.parse(dueAtIso)
  const remindMs = Date.parse(remindAtIso)
  if (Number.isNaN(dueMs) || Number.isNaN(remindMs)) {
    return { preset: 'custom', customRemindAtIso: remindAtIso }
  }

  const diffMinutes = Math.round((dueMs - remindMs) / 60_000)
  if (diffMinutes === 0) {
    return { preset: 'at_due', customRemindAtIso: remindAtIso }
  }
  if (diffMinutes === 15) {
    return { preset: 'before_15m', customRemindAtIso: remindAtIso }
  }
  if (diffMinutes === 30) {
    return { preset: 'before_30m', customRemindAtIso: remindAtIso }
  }
  if (diffMinutes === 60) {
    return { preset: 'before_60m', customRemindAtIso: remindAtIso }
  }

  return { preset: 'custom', customRemindAtIso: remindAtIso }
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatReminderOffsetBadge(dueAtIso: string | null, remindAtIso: string): string {
  if (dueAtIso) {
    const dueMs = Date.parse(dueAtIso)
    const remindMs = Date.parse(remindAtIso)
    if (!Number.isNaN(dueMs) && !Number.isNaN(remindMs)) {
      const diffMinutes = Math.round((dueMs - remindMs) / 60_000)
      if (diffMinutes === 0) return 'Nhắc đúng hạn'
      if (diffMinutes === 15) return 'Nhắc trước 15p'
      if (diffMinutes === 30) return 'Nhắc trước 30p'
      if (diffMinutes === 60) return 'Nhắc trước 1h'
    }
  }

  const d = new Date(remindAtIso)
  if (Number.isNaN(d.getTime())) return 'Có nhắc'
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())} · ${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`
}
