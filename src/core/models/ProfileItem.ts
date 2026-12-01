export type ProfileSource = 'user' | 'inferred'

export type ProfileCategory = 'general' | 'preference' | 'work' | 'fact'

export const PROFILE_CATEGORY_LABELS: Record<ProfileCategory, string> = {
  general: 'Chung',
  preference: 'Sở thích',
  work: 'Công việc',
  fact: 'Thông tin cá nhân'
}

export interface ProfileItem {
  id: number
  key: string
  value: string
  enabled: boolean
  source: ProfileSource
  category: ProfileCategory
  createdAt: string
  updatedAt: string
}

export interface UpsertProfileItemInput {
  key: string
  value: string
  enabled?: boolean
  source?: ProfileSource
  category?: ProfileCategory
}

export function isValidProfileSource(val: unknown): val is ProfileSource {
  return val === 'user' || val === 'inferred'
}

export function isValidProfileCategory(val: unknown): val is ProfileCategory {
  return val === 'general' || val === 'preference' || val === 'work' || val === 'fact'
}
