import { ipcMain } from 'electron'
import type {
  ProfileCategory,
  ProfileItem,
  UpsertProfileItemInput
} from '../../core/models/ProfileItem'
import { DatabaseError, NotFoundError, ValidationError } from '../../core/models/ModelError'
import type { ProfileService } from '../../core/services/ProfileService'

export interface ProfileListIpcResponse {
  success: boolean
  items?: ProfileItem[]
  code?: string
  error?: string
}

export interface ProfileActionIpcResponse {
  success: boolean
  item?: ProfileItem
  clearedCount?: number
  code?: string
  error?: string
}

function mapProfileError(err: unknown): { code: string; error: string } {
  if (err instanceof ValidationError || err instanceof NotFoundError) {
    return { code: err.code, error: err.message }
  }
  if (err instanceof DatabaseError) {
    return {
      code: err.code,
      error: 'Cơ sở dữ liệu hiện không khả dụng. Không thể truy cập hồ sơ cá nhân.'
    }
  }
  return {
    code: 'UNKNOWN_ERROR',
    error: err instanceof Error ? err.message : 'Đã xảy ra lỗi khi xử lý hồ sơ cá nhân.'
  }
}

export function registerProfileIpc(
  profileService: ProfileService,
  options?: { onChanged?: () => void }
): void {
  ipcMain.handle('profile:list', async (): Promise<ProfileListIpcResponse> => {
    try {
      const items = await profileService.listItems()
      return { success: true, items }
    } catch (err: unknown) {
      const mapped = mapProfileError(err)
      return { success: false, code: mapped.code, error: mapped.error }
    }
  })

  ipcMain.handle('profile:upsert', async (_, input: unknown): Promise<ProfileActionIpcResponse> => {
    try {
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return {
          success: false,
          code: 'INVALID_INPUT',
          error: 'Dữ liệu mục hồ sơ không hợp lệ.'
        }
      }
      const raw = input as Record<string, unknown>
      const payload: UpsertProfileItemInput = {
        key: typeof raw.key === 'string' ? raw.key : '',
        value: typeof raw.value === 'string' ? raw.value : '',
        enabled: raw.enabled === undefined ? undefined : Boolean(raw.enabled),
        category: typeof raw.category === 'string' ? (raw.category as ProfileCategory) : undefined
      }
      const item = await profileService.upsertItem(payload)
      options?.onChanged?.()
      return { success: true, item }
    } catch (err: unknown) {
      const mapped = mapProfileError(err)
      return { success: false, code: mapped.code, error: mapped.error }
    }
  })

  ipcMain.handle(
    'profile:toggle',
    async (_, id: unknown, enabled?: unknown): Promise<ProfileActionIpcResponse> => {
      try {
        const numericId = Number(id)
        const item = await profileService.toggleItem(
          numericId,
          enabled === undefined ? undefined : Boolean(enabled)
        )
        options?.onChanged?.()
        return { success: true, item }
      } catch (err: unknown) {
        const mapped = mapProfileError(err)
        return { success: false, code: mapped.code, error: mapped.error }
      }
    }
  )

  ipcMain.handle('profile:delete', async (_, id: unknown): Promise<ProfileActionIpcResponse> => {
    try {
      await profileService.deleteItem(Number(id))
      options?.onChanged?.()
      return { success: true }
    } catch (err: unknown) {
      const mapped = mapProfileError(err)
      return { success: false, code: mapped.code, error: mapped.error }
    }
  })

  ipcMain.handle('profile:clear', async (): Promise<ProfileActionIpcResponse> => {
    try {
      const clearedCount = await profileService.clearAll()
      options?.onChanged?.()
      return { success: true, clearedCount }
    } catch (err: unknown) {
      const mapped = mapProfileError(err)
      return { success: false, code: mapped.code, error: mapped.error }
    }
  })
}
