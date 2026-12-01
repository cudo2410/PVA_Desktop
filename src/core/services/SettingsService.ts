import {
  DEFAULT_APP_SETTINGS,
  isValidAvatarMode,
  isValidModelName,
  isValidThemeMode
} from '../models/AppSettings'
import type { AppSettings, UpdateAppSettingsInput } from '../models/AppSettings'
import { ValidationError } from '../models/ModelError'
import type { SettingsRepository } from '../ports/SettingsRepository'

export const SETTINGS_KEYS = {
  theme: 'app_theme',
  model: 'ai_model',
  chatPersistence: 'chat_persistence',
  avatarMode: 'avatar_mode'
} as const

export interface SettingsServiceOptions {
  onSettingsChanged?: (settings: AppSettings) => void | Promise<void>
}

export class SettingsService {
  private readonly repository: SettingsRepository
  private readonly onSettingsChanged?: (settings: AppSettings) => void | Promise<void>

  constructor(repository: SettingsRepository, options?: SettingsServiceOptions) {
    this.repository = repository
    this.onSettingsChanged = options?.onSettingsChanged
  }

  async getSettings(): Promise<AppSettings> {
    const raw = await this.repository.getAll()

    const rawTheme = raw[SETTINGS_KEYS.theme]
    const rawModel = raw[SETTINGS_KEYS.model]
    const rawPersistence = raw[SETTINGS_KEYS.chatPersistence]
    const rawAvatar = raw[SETTINGS_KEYS.avatarMode]

    let chatPersistence = DEFAULT_APP_SETTINGS.chatPersistence
    if (rawPersistence === 'true' || rawPersistence === '1') {
      chatPersistence = true
    } else if (rawPersistence === 'false' || rawPersistence === '0') {
      chatPersistence = false
    }

    return {
      theme: isValidThemeMode(rawTheme) ? rawTheme : DEFAULT_APP_SETTINGS.theme,
      model: isValidModelName(rawModel) ? rawModel.trim() : DEFAULT_APP_SETTINGS.model,
      chatPersistence,
      avatarMode: isValidAvatarMode(rawAvatar) ? rawAvatar : DEFAULT_APP_SETTINGS.avatarMode
    }
  }

  async updateSettings(input: UpdateAppSettingsInput): Promise<AppSettings> {
    if (!input || typeof input !== 'object') {
      throw new ValidationError('Dữ liệu cấu hình không hợp lệ.')
    }

    const current = await this.getSettings()
    const next: AppSettings = { ...current }
    const entriesToWrite: Record<string, string> = {}

    if (input.theme !== undefined) {
      if (!isValidThemeMode(input.theme)) {
        throw new ValidationError('Giao diện chỉ chấp nhận chế độ sáng (light) hoặc tối (dark).')
      }
      next.theme = input.theme
      entriesToWrite[SETTINGS_KEYS.theme] = input.theme
    }

    if (input.model !== undefined) {
      if (!isValidModelName(input.model)) {
        throw new ValidationError(
          'Tên mô hình không hợp lệ (dài 2–80 ký tự, chỉ gồm chữ, số, dấu chấm, gạch ngang, gạch dưới và dấu hai chấm).'
        )
      }
      const normalizedModel = input.model.trim()
      next.model = normalizedModel
      entriesToWrite[SETTINGS_KEYS.model] = normalizedModel
    }

    if (input.chatPersistence !== undefined) {
      if (typeof input.chatPersistence !== 'boolean') {
        throw new ValidationError('Tùy chọn lưu lịch sử phải là giá trị bật/tắt (boolean).')
      }
      next.chatPersistence = input.chatPersistence
      entriesToWrite[SETTINGS_KEYS.chatPersistence] = input.chatPersistence ? 'true' : 'false'
    }

    if (input.avatarMode !== undefined) {
      if (!isValidAvatarMode(input.avatarMode)) {
        throw new ValidationError(
          'Chế độ hiển thị Avatar chỉ chấp nhận hoạt ảnh (animated), tĩnh (static) hoặc tắt (off).'
        )
      }
      next.avatarMode = input.avatarMode
      entriesToWrite[SETTINGS_KEYS.avatarMode] = input.avatarMode
    }

    if (Object.keys(entriesToWrite).length > 0) {
      await this.repository.setMany(entriesToWrite)
      await this.onSettingsChanged?.(next)
    }

    return next
  }

  async resetSettings(): Promise<AppSettings> {
    const defaults: AppSettings = { ...DEFAULT_APP_SETTINGS }
    await this.repository.setMany({
      [SETTINGS_KEYS.theme]: defaults.theme,
      [SETTINGS_KEYS.model]: defaults.model,
      [SETTINGS_KEYS.chatPersistence]: defaults.chatPersistence ? 'true' : 'false',
      [SETTINGS_KEYS.avatarMode]: defaults.avatarMode
    })
    await this.onSettingsChanged?.(defaults)
    return defaults
  }
}
