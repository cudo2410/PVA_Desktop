import { useCallback, useEffect, useState } from 'react'
import type { UpsertAllowlistEntryInput } from '@core/models/Allowlist'
import type { AllowlistEntryWithStatus, PermissionOpenResult } from '@core/services/PermissionGuard'
import type { PendingOpenConfirmation } from '@core/services/ChatService'

export interface UseAllowlistReturn {
  entries: AllowlistEntryWithStatus[]
  isLoading: boolean
  error: string | null
  actionFeedback: string | null
  pendingConfirmation: PendingOpenConfirmation | null
  clearError: () => void
  clearFeedback: () => void
  dismissPendingConfirmation: () => void
  refresh: () => Promise<void>
  upsertEntry: (input: UpsertAllowlistEntryInput) => Promise<boolean>
  deleteEntry: (id: string) => Promise<boolean>
  resetConfirmations: () => Promise<boolean>
  requestOpen: (targetQuery: string) => Promise<PermissionOpenResult | null>
  confirmPendingOpen: (remember?: boolean) => Promise<PermissionOpenResult | null>
}

export function useAllowlist(): UseAllowlistReturn {
  const [entries, setEntries] = useState<AllowlistEntryWithStatus[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [actionFeedback, setActionFeedback] = useState<string | null>(null)
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingOpenConfirmation | null>(
    null
  )

  const refresh = useCallback(async (): Promise<void> => {
    if (!window.api?.permissions?.listAllowlist) return
    setIsLoading(true)
    try {
      const res = await window.api.permissions.listAllowlist()
      if (res.success && Array.isArray(res.entries)) {
        setEntries(res.entries)
        setError(null)
      } else {
        setError(res.error || 'Không thể tải danh sách allowlist.')
      }
    } catch (err: unknown) {
      console.error('Lỗi khi tải allowlist:', err)
      setError('Không thể tải danh sách allowlist lúc này.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let isMounted = true
    const loadInitial = async (): Promise<void> => {
      await Promise.resolve()
      if (!isMounted || !window.api?.permissions?.listAllowlist) return
      setIsLoading(true)
      try {
        const res = await window.api.permissions.listAllowlist()
        if (!isMounted) return
        if (res.success && Array.isArray(res.entries)) {
          setEntries(res.entries)
          setError(null)
        } else {
          setError(res.error || 'Không thể tải danh sách allowlist.')
        }
      } catch (err: unknown) {
        console.error('Lỗi khi tải allowlist:', err)
        if (isMounted) {
          setError('Không thể tải danh sách allowlist lúc này.')
        }
      } finally {
        if (isMounted) {
          setIsLoading(false)
        }
      }
    }
    void loadInitial()
    return (): void => {
      isMounted = false
    }
  }, [])

  useEffect(() => {
    if (!window.api?.permissions?.onUpdated) return
    const unsubscribe = window.api.permissions.onUpdated(() => {
      void refresh()
    })
    return (): void => unsubscribe()
  }, [refresh])

  useEffect(() => {
    if (!window.api?.permissions?.onConfirmRequest) return
    const unsubscribe = window.api.permissions.onConfirmRequest((payload) => {
      setPendingConfirmation(payload)
    })
    return (): void => unsubscribe()
  }, [])

  const upsertEntry = useCallback(
    async (input: UpsertAllowlistEntryInput): Promise<boolean> => {
      if (!window.api?.permissions?.upsertAllowlist) return false
      const res = await window.api.permissions.upsertAllowlist(input)
      if (!res.success) {
        setError(res.error || 'Không thể lưu mục allowlist.')
        return false
      }
      setError(null)
      await refresh()
      return true
    },
    [refresh]
  )

  const deleteEntry = useCallback(
    async (id: string): Promise<boolean> => {
      if (!window.api?.permissions?.deleteAllowlist) return false
      const res = await window.api.permissions.deleteAllowlist(id)
      if (!res.success) {
        setError(res.error || 'Không thể xóa mục allowlist.')
        return false
      }
      setError(null)
      await refresh()
      return true
    },
    [refresh]
  )

  const resetConfirmations = useCallback(async (): Promise<boolean> => {
    if (!window.api?.permissions?.resetConfirmations) return false
    const res = await window.api.permissions.resetConfirmations()
    if (!res.success) {
      setError(res.error || 'Không thể đặt lại ghi nhớ xác nhận.')
      return false
    }
    setError(null)
    await refresh()
    return true
  }, [refresh])

  const requestOpen = useCallback(
    async (targetQuery: string): Promise<PermissionOpenResult | null> => {
      if (!window.api?.permissions?.requestOpen) return null
      const res = await window.api.permissions.requestOpen(targetQuery)
      if (!res.success || !res.result) {
        setError(res.error || 'Không thể kiểm tra quyền mở mục này.')
        return null
      }
      const openResult = res.result
      if (openResult.status === 'needs_confirmation') {
        setError(null)
        setPendingConfirmation({
          entry: openResult.entry,
          riskLevel: openResult.riskLevel
        })
      } else if (openResult.status === 'denied') {
        setError(openResult.reason)
      } else if (openResult.status === 'execution_failed') {
        setError(openResult.reason)
      } else if (openResult.status === 'executed') {
        setError(null)
        setActionFeedback(openResult.message)
      }
      return openResult
    },
    []
  )

  const confirmPendingOpen = useCallback(
    async (remember = true): Promise<PermissionOpenResult | null> => {
      if (!pendingConfirmation || !window.api?.permissions?.confirmOpen) return null
      const entryId = pendingConfirmation.entry.id
      setPendingConfirmation(null)

      const res = await window.api.permissions.confirmOpen(entryId, remember)
      if (!res.success || !res.result) {
        setError(res.error || 'Không thể thực hiện mở mục đã xác nhận.')
        return null
      }

      const openResult = res.result
      if (openResult.status === 'executed') {
        setError(null)
        setActionFeedback(openResult.message)
        await refresh()
      } else if (openResult.status === 'denied') {
        setError(openResult.reason)
      } else if (openResult.status === 'execution_failed') {
        setError(openResult.reason)
      }
      return openResult
    },
    [pendingConfirmation, refresh]
  )

  const dismissPendingConfirmation = useCallback((): void => {
    setPendingConfirmation(null)
  }, [])

  const clearError = useCallback((): void => {
    setError(null)
  }, [])

  const clearFeedback = useCallback((): void => {
    setActionFeedback(null)
  }, [])

  return {
    entries,
    isLoading,
    error,
    actionFeedback,
    pendingConfirmation,
    clearError,
    clearFeedback,
    dismissPendingConfirmation,
    refresh,
    upsertEntry,
    deleteEntry,
    resetConfirmations,
    requestOpen,
    confirmPendingOpen
  }
}
