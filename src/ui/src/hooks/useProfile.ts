import { useCallback, useEffect, useState } from 'react'
import type { ProfileItem, UpsertProfileItemInput } from '@core/models/ProfileItem'

export interface UseProfileReturn {
  items: ProfileItem[]
  isLoading: boolean
  error: string | null
  clearError: () => void
  refresh: () => Promise<void>
  upsertItem: (input: UpsertProfileItemInput) => Promise<boolean>
  toggleItem: (id: number, enabled?: boolean) => Promise<boolean>
  deleteItem: (id: number) => Promise<boolean>
  clearAll: () => Promise<boolean>
}

export function useProfile(): UseProfileReturn {
  const [items, setItems] = useState<ProfileItem[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async (): Promise<void> => {
    if (!window.api?.profile?.list) return
    setIsLoading(true)
    try {
      const res = await window.api.profile.list()
      if (res.success && Array.isArray(res.items)) {
        setItems(res.items)
        setError(null)
      } else {
        setError(res.error || 'Không thể tải hồ sơ cá nhân.')
      }
    } catch (err: unknown) {
      console.error('Lỗi khi tải hồ sơ cá nhân:', err)
      setError('Không thể tải hồ sơ cá nhân lúc này.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let isMounted = true
    const loadInitial = async (): Promise<void> => {
      await Promise.resolve()
      if (!isMounted || !window.api?.profile?.list) return
      setIsLoading(true)
      try {
        const res = await window.api.profile.list()
        if (!isMounted) return
        if (res.success && Array.isArray(res.items)) {
          setItems(res.items)
          setError(null)
        } else {
          setError(res.error || 'Không thể tải hồ sơ cá nhân.')
        }
      } catch (err: unknown) {
        console.error('Lỗi khi tải hồ sơ cá nhân:', err)
        if (isMounted) {
          setError('Không thể tải hồ sơ cá nhân lúc này.')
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
    if (!window.api?.profile?.onUpdated) return
    const unsubscribe = window.api.profile.onUpdated(() => {
      void refresh()
    })
    return (): void => unsubscribe()
  }, [refresh])

  const upsertItem = useCallback(
    async (input: UpsertProfileItemInput): Promise<boolean> => {
      if (!window.api?.profile?.upsert) return false
      const res = await window.api.profile.upsert(input)
      if (!res.success) {
        setError(res.error || 'Không thể lưu thông tin hồ sơ.')
        return false
      }
      setError(null)
      await refresh()
      return true
    },
    [refresh]
  )

  const toggleItem = useCallback(
    async (id: number, enabled?: boolean): Promise<boolean> => {
      if (!window.api?.profile?.toggle) return false
      const res = await window.api.profile.toggle(id, enabled)
      if (!res.success) {
        setError(res.error || 'Không thể cập nhật trạng thái mục hồ sơ.')
        return false
      }
      setError(null)
      await refresh()
      return true
    },
    [refresh]
  )

  const deleteItem = useCallback(
    async (id: number): Promise<boolean> => {
      if (!window.api?.profile?.delete) return false
      const res = await window.api.profile.delete(id)
      if (!res.success) {
        setError(res.error || 'Không thể xóa mục hồ sơ.')
        return false
      }
      setError(null)
      await refresh()
      return true
    },
    [refresh]
  )

  const clearAll = useCallback(async (): Promise<boolean> => {
    if (!window.api?.profile?.clear) return false
    const res = await window.api.profile.clear()
    if (!res.success) {
      setError(res.error || 'Không thể xóa toàn bộ hồ sơ.')
      return false
    }
    setError(null)
    await refresh()
    return true
  }, [refresh])

  const clearError = useCallback((): void => {
    setError(null)
  }, [])

  return {
    items,
    isLoading,
    error,
    clearError,
    refresh,
    upsertItem,
    toggleItem,
    deleteItem,
    clearAll
  }
}
