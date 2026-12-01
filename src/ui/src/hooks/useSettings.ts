import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_APP_SETTINGS } from '@core/models/AppSettings'
import type { AppSettings, ModelOptionItem, UpdateAppSettingsInput } from '@core/models/AppSettings'

export interface UseSettingsReturn {
  settings: AppSettings
  models: ModelOptionItem[]
  isLoading: boolean
  isSaving: boolean
  error: string | null
  clearError: () => void
  refresh: () => Promise<void>
  refreshModels: () => Promise<void>
  updateSettings: (input: UpdateAppSettingsInput) => Promise<boolean>
  resetSettings: () => Promise<boolean>
}

export function useSettings(): UseSettingsReturn {
  const [settings, setSettings] = useState<AppSettings>({ ...DEFAULT_APP_SETTINGS })
  const [models, setModels] = useState<ModelOptionItem[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Áp dụng thuộc tính data-theme lên phần tử gốc mỗi khi theme thay đổi
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme
  }, [settings.theme])

  const refreshModels = useCallback(async (): Promise<void> => {
    if (!window.api?.settings?.listModels) return
    try {
      const res = await window.api.settings.listModels()
      if (res.success && Array.isArray(res.models)) {
        setModels(res.models)
      }
    } catch (err: unknown) {
      console.error('Lỗi khi tải danh sách mô hình:', err)
    }
  }, [])

  const refresh = useCallback(async (): Promise<void> => {
    if (!window.api?.settings?.get) return
    setIsLoading(true)
    try {
      const res = await window.api.settings.get()
      if (res.success && res.settings) {
        setSettings(res.settings)
        setError(null)
      } else if (res.error) {
        setError(res.error)
      }
    } catch (err: unknown) {
      console.error('Lỗi khi tải cấu hình ứng dụng:', err)
      setError('Không thể tải cấu hình ứng dụng.')
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    let isMounted = true
    const loadInitial = async (): Promise<void> => {
      await Promise.resolve()
      if (!isMounted) return
      if (window.api?.settings?.get) {
        setIsLoading(true)
        try {
          const res = await window.api.settings.get()
          if (!isMounted) return
          if (res.success && res.settings) {
            setSettings(res.settings)
            setError(null)
          } else if (res.error) {
            setError(res.error)
          }
        } catch (err: unknown) {
          console.error('Lỗi khi tải cấu hình ứng dụng:', err)
          if (isMounted) {
            setError('Không thể tải cấu hình ứng dụng.')
          }
        } finally {
          if (isMounted) {
            setIsLoading(false)
          }
        }
      }

      if (window.api?.settings?.listModels) {
        try {
          const res = await window.api.settings.listModels()
          if (isMounted && res.success && Array.isArray(res.models)) {
            setModels(res.models)
          }
        } catch (err: unknown) {
          console.error('Lỗi khi tải danh sách mô hình:', err)
        }
      }
    }

    void loadInitial()
    return (): void => {
      isMounted = false
    }
  }, [])

  useEffect(() => {
    if (!window.api?.settings?.onUpdated) return
    const unsubscribe = window.api.settings.onUpdated((updated) => {
      setSettings(updated)
    })
    return (): void => unsubscribe()
  }, [])

  const updateSettings = useCallback(async (input: UpdateAppSettingsInput): Promise<boolean> => {
    if (!window.api?.settings?.update) {
      setSettings((prev) => ({ ...prev, ...input }))
      return true
    }
    setIsSaving(true)
    try {
      const res = await window.api.settings.update(input)
      if (!res.success || !res.settings) {
        setError(res.error || 'Không thể lưu cấu hình.')
        return false
      }
      setSettings(res.settings)
      setError(null)
      return true
    } catch (err: unknown) {
      console.error('Lỗi khi cập nhật cấu hình:', err)
      setError('Không thể lưu cấu hình lúc này.')
      return false
    } finally {
      setIsSaving(false)
    }
  }, [])

  const resetSettings = useCallback(async (): Promise<boolean> => {
    if (!window.api?.settings?.reset) {
      setSettings({ ...DEFAULT_APP_SETTINGS })
      return true
    }
    setIsSaving(true)
    try {
      const res = await window.api.settings.reset()
      if (!res.success || !res.settings) {
        setError(res.error || 'Không thể khôi phục cấu hình mặc định.')
        return false
      }
      setSettings(res.settings)
      setError(null)
      return true
    } catch (err: unknown) {
      console.error('Lỗi khi khôi phục cấu hình mặc định:', err)
      setError('Không thể khôi phục cấu hình mặc định lúc này.')
      return false
    } finally {
      setIsSaving(false)
    }
  }, [])

  const clearError = useCallback((): void => {
    setError(null)
  }, [])

  return {
    settings,
    models,
    isLoading,
    isSaving,
    error,
    clearError,
    refresh,
    refreshModels,
    updateSettings,
    resetSettings
  }
}
