import { ipcMain } from 'electron'
import type { UpsertAllowlistEntryInput } from '../../core/models/Allowlist'
import { isValidAllowlistKind } from '../../core/models/Allowlist'
import { DatabaseError, ValidationError } from '../../core/models/ModelError'
import type {
  AllowlistEntryWithStatus,
  PermissionGuard,
  PermissionOpenResult
} from '../../core/services/PermissionGuard'

export interface AllowlistListIpcResponse {
  success: boolean
  entries?: AllowlistEntryWithStatus[]
  code?: string
  error?: string
}

export interface AllowlistEntryIpcResponse {
  success: boolean
  entry?: AllowlistEntryWithStatus
  code?: string
  error?: string
}

export interface PermissionOpenIpcResponse {
  success: boolean
  result?: PermissionOpenResult
  code?: string
  error?: string
}

function mapPermissionError(err: unknown): { code: string; error: string } {
  if (err instanceof ValidationError) {
    return { code: err.code, error: err.message }
  }
  if (err instanceof DatabaseError) {
    return {
      code: err.code,
      error: 'Cơ sở dữ liệu hiện không khả dụng. Không thể đọc trạng thái xác nhận.'
    }
  }
  return {
    code: 'UNKNOWN_ERROR',
    error: err instanceof Error ? err.message : 'Đã xảy ra lỗi khi kiểm tra quyền thao tác.'
  }
}

export function registerPermissionsIpc(
  permissionGuard: PermissionGuard,
  options?: { onChanged?: () => void }
): void {
  ipcMain.handle('permissions:allowlist:list', async (): Promise<AllowlistListIpcResponse> => {
    try {
      const entries = await permissionGuard.listEntries()
      return { success: true, entries }
    } catch (err: unknown) {
      const mapped = mapPermissionError(err)
      return { success: false, code: mapped.code, error: mapped.error }
    }
  })

  ipcMain.handle(
    'permissions:allowlist:upsert',
    async (_, input: unknown): Promise<AllowlistEntryIpcResponse> => {
      try {
        if (!input || typeof input !== 'object' || Array.isArray(input)) {
          return {
            success: false,
            code: 'INVALID_INPUT',
            error: 'Dữ liệu mục allowlist không hợp lệ.'
          }
        }
        const raw = input as Record<string, unknown>
        if (!isValidAllowlistKind(raw.kind)) {
          return {
            success: false,
            code: 'INVALID_INPUT',
            error: 'Loại mục allowlist phải là Website (url) hoặc Ứng dụng (app).'
          }
        }

        const payload: UpsertAllowlistEntryInput = {
          id: typeof raw.id === 'string' ? raw.id : undefined,
          name: typeof raw.name === 'string' ? raw.name : '',
          kind: raw.kind,
          target: typeof raw.target === 'string' ? raw.target : '',
          args: Array.isArray(raw.args)
            ? raw.args.filter((a): a is string => typeof a === 'string')
            : undefined,
          aliases: Array.isArray(raw.aliases)
            ? raw.aliases.filter((a): a is string => typeof a === 'string')
            : undefined,
          enabled: raw.enabled === undefined ? undefined : Boolean(raw.enabled)
        }

        const entry = await permissionGuard.upsertEntry(payload)
        options?.onChanged?.()
        return { success: true, entry }
      } catch (err: unknown) {
        const mapped = mapPermissionError(err)
        return { success: false, code: mapped.code, error: mapped.error }
      }
    }
  )

  ipcMain.handle(
    'permissions:allowlist:delete',
    async (_, id: unknown): Promise<{ success: boolean; code?: string; error?: string }> => {
      try {
        const deleted = await permissionGuard.deleteEntry(typeof id === 'string' ? id : '')
        if (!deleted) {
          return {
            success: false,
            code: 'NOT_FOUND',
            error: 'Không tìm thấy mục cần xóa trong allowlist.'
          }
        }
        options?.onChanged?.()
        return { success: true }
      } catch (err: unknown) {
        const mapped = mapPermissionError(err)
        return { success: false, code: mapped.code, error: mapped.error }
      }
    }
  )

  ipcMain.handle(
    'permissions:allowlist:reset-confirmations',
    async (): Promise<{ success: boolean; code?: string; error?: string }> => {
      try {
        await permissionGuard.resetConfirmations()
        options?.onChanged?.()
        return { success: true }
      } catch (err: unknown) {
        const mapped = mapPermissionError(err)
        return { success: false, code: mapped.code, error: mapped.error }
      }
    }
  )

  ipcMain.handle(
    'permissions:open',
    async (_, targetQuery: unknown): Promise<PermissionOpenIpcResponse> => {
      try {
        const result = await permissionGuard.requestOpen(
          typeof targetQuery === 'string' ? targetQuery : ''
        )
        return { success: true, result }
      } catch (err: unknown) {
        const mapped = mapPermissionError(err)
        return { success: false, code: mapped.code, error: mapped.error }
      }
    }
  )

  ipcMain.handle(
    'permissions:confirm-open',
    async (_, entryId: unknown, remember = true): Promise<PermissionOpenIpcResponse> => {
      try {
        const result = await permissionGuard.confirmAndOpen(
          typeof entryId === 'string' ? entryId : '',
          Boolean(remember)
        )
        if (result.status === 'executed') {
          options?.onChanged?.()
        }
        return { success: true, result }
      } catch (err: unknown) {
        const mapped = mapPermissionError(err)
        return { success: false, code: mapped.code, error: mapped.error }
      }
    }
  )
}
