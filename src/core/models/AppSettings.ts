export type ThemeMode = 'dark' | 'light'

export type AvatarMode = 'animated' | 'static' | 'off'

export interface AppSettings {
  theme: ThemeMode
  model: string
  chatPersistence: boolean
  avatarMode: AvatarMode
}

export interface UpdateAppSettingsInput {
  theme?: ThemeMode
  model?: string
  chatPersistence?: boolean
  avatarMode?: AvatarMode
}

export interface ModelOptionItem {
  name: string
  installed: boolean
  suggested: boolean
}

export const DEFAULT_APP_SETTINGS: Readonly<AppSettings> = {
  theme: 'dark',
  model: 'qwen3:1.7b',
  chatPersistence: true,
  avatarMode: 'animated'
}

export const SUGGESTED_MODELS: readonly string[] = ['qwen3:1.7b', 'qwen3:4b', 'gemma3:4b']

const MODEL_NAME_REGEX = /^[a-zA-Z0-9._-]+(?::[a-zA-Z0-9._-]+)?$/

export function isValidThemeMode(val: unknown): val is ThemeMode {
  return val === 'dark' || val === 'light'
}

export function isValidAvatarMode(val: unknown): val is AvatarMode {
  return val === 'animated' || val === 'static' || val === 'off'
}

export function isValidModelName(val: unknown): val is string {
  if (typeof val !== 'string') return false
  const trimmed = val.trim()
  if (trimmed.length < 2 || trimmed.length > 80) return false
  return MODEL_NAME_REGEX.test(trimmed)
}
