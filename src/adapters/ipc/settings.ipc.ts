import { ipcMain } from 'electron'
import { SUGGESTED_MODELS } from '../../core/models/AppSettings'
import type {
  AppSettings,
  ModelOptionItem,
  UpdateAppSettingsInput
} from '../../core/models/AppSettings'
import { DatabaseError, ValidationError } from '../../core/models/ModelError'
import type { SettingsService } from '../../core/services/SettingsService'

export interface SettingsIpcResponse {
  success: boolean
  settings?: AppSettings
  code?: string
  error?: string
}

export interface SettingsModelsIpcResponse {
  success: boolean
  models?: ModelOptionItem[]
  code?: string
  error?: string
}

export interface RegisterSettingsIpcOptions {
  listInstalledModels?: () => Promise<string[]>
}

function mapSettingsError(err: unknown): { code: string; error: string } {
  if (err instanceof ValidationError) {
    return { code: err.code, error: err.message }
  }
  if (err instanceof DatabaseError) {
    return {
      code: err.code,
      error: 'Cơ sở dữ liệu hiện không khả dụng. Không thể đọc hoặc lưu cấu hình.'
    }
  }
  return {
    code: 'UNKNOWN_ERROR',
    error: err instanceof Error ? err.message : 'Đã xảy ra lỗi khi xử lý cấu hình ứng dụng.'
  }
}

export function registerSettingsIpc(
  settingsService: SettingsService,
  options?: RegisterSettingsIpcOptions
): void {
  ipcMain.handle('settings:get', async (): Promise<SettingsIpcResponse> => {
    try {
      const settings = await settingsService.getSettings()
      return { success: true, settings }
    } catch (err: unknown) {
      const mapped = mapSettingsError(err)
      return { success: false, code: mapped.code, error: mapped.error }
    }
  })

  ipcMain.handle('settings:update', async (_, input: unknown): Promise<SettingsIpcResponse> => {
    try {
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return {
          success: false,
          code: 'INVALID_INPUT',
          error: 'Dữ liệu cập nhật cấu hình không hợp lệ.'
        }
      }

      const raw = input as Record<string, unknown>
      const payload: UpdateAppSettingsInput = {}

      if (raw.theme !== undefined) {
        payload.theme = raw.theme as UpdateAppSettingsInput['theme']
      }
      if (raw.model !== undefined) {
        payload.model = raw.model as UpdateAppSettingsInput['model']
      }
      if (raw.chatPersistence !== undefined) {
        payload.chatPersistence = raw.chatPersistence as UpdateAppSettingsInput['chatPersistence']
      }
      if (raw.avatarMode !== undefined) {
        payload.avatarMode = raw.avatarMode as UpdateAppSettingsInput['avatarMode']
      }

      const settings = await settingsService.updateSettings(payload)
      return { success: true, settings }
    } catch (err: unknown) {
      const mapped = mapSettingsError(err)
      return { success: false, code: mapped.code, error: mapped.error }
    }
  })

  ipcMain.handle('settings:reset', async (): Promise<SettingsIpcResponse> => {
    try {
      const settings = await settingsService.resetSettings()
      return { success: true, settings }
    } catch (err: unknown) {
      const mapped = mapSettingsError(err)
      return { success: false, code: mapped.code, error: mapped.error }
    }
  })

  ipcMain.handle('settings:models', async (): Promise<SettingsModelsIpcResponse> => {
    try {
      const installed = options?.listInstalledModels ? await options.listInstalledModels() : []
      const installedSet = new Set(installed.map((m) => m.trim()).filter(Boolean))
      const suggestedSet = new Set(SUGGESTED_MODELS)
      const seen = new Set<string>()
      const models: ModelOptionItem[] = []

      for (const name of SUGGESTED_MODELS) {
        if (seen.has(name)) continue
        seen.add(name)
        const isInstalled =
          installedSet.has(name) || installed.some((item) => item === `${name}:latest`)
        models.push({ name, installed: isInstalled, suggested: true })
      }

      for (const name of installedSet) {
        if (seen.has(name)) continue
        seen.add(name)
        models.push({
          name,
          installed: true,
          suggested: suggestedSet.has(name)
        })
      }

      return { success: true, models }
    } catch (err: unknown) {
      const mapped = mapSettingsError(err)
      return { success: false, code: mapped.code, error: mapped.error }
    }
  })
}
