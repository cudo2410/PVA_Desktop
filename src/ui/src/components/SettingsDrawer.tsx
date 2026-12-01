import React, { useEffect, useState } from 'react'
import { isValidModelName } from '@core/models/AppSettings'
import type { AvatarMode, ThemeMode } from '@core/models/AppSettings'
import { PROFILE_CATEGORY_LABELS } from '@core/models/ProfileItem'
import type { ProfileCategory } from '@core/models/ProfileItem'
import { validateAllowlistAppPath, validateAllowlistUrl } from '@core/models/Allowlist'
import type { AllowlistTargetKind } from '@core/models/Allowlist'
import type { UseSettingsReturn } from '../hooks/useSettings'
import type { UseProfileReturn } from '../hooks/useProfile'
import type { UseAllowlistReturn } from '../hooks/useAllowlist'
import { ConfirmModal } from './ConfirmModal'
import { GlassSelect } from './GlassSelect'
import type { GlassSelectOption } from './GlassSelect'
import './SettingsDrawer.css'

export type SettingsTab = 'general' | 'profile' | 'permissions'

export interface SettingsDrawerProps {
  isOpen: boolean
  onClose: () => void
  settingsState: UseSettingsReturn
  profileState: UseProfileReturn
  allowlistState: UseAllowlistReturn
}

const PROFILE_CATEGORY_OPTIONS: readonly GlassSelectOption<ProfileCategory>[] = [
  { value: 'general', label: PROFILE_CATEGORY_LABELS.general },
  { value: 'fact', label: PROFILE_CATEGORY_LABELS.fact },
  { value: 'preference', label: PROFILE_CATEGORY_LABELS.preference },
  { value: 'work', label: PROFILE_CATEGORY_LABELS.work }
]

const AVATAR_MODES: readonly { value: AvatarMode; label: string }[] = [
  { value: 'animated', label: 'Hoạt ảnh' },
  { value: 'static', label: 'Ảnh tĩnh' },
  { value: 'off', label: 'Tắt' }
]

const THEME_MODES: readonly { value: ThemeMode; label: string }[] = [
  { value: 'dark', label: 'Tối (Dark)' },
  { value: 'light', label: 'Sáng (Light)' }
]

export function SettingsDrawer({
  isOpen,
  onClose,
  settingsState,
  profileState,
  allowlistState
}: SettingsDrawerProps): React.JSX.Element | null {
  const [prevIsOpen, setPrevIsOpen] = useState(isOpen)
  const [rendered, setRendered] = useState(isOpen)
  const [isClosing, setIsClosing] = useState(false)
  const [activeTab, setActiveTab] = useState<SettingsTab>('general')

  const [customModelInput, setCustomModelInput] = useState(settingsState.settings.model)
  const [prevModelProp, setPrevModelProp] = useState(settingsState.settings.model)
  const [validationMsg, setValidationMsg] = useState<string | null>(null)
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null)

  // State tab Hồ sơ cá nhân (FR-08)
  const [profileKey, setProfileKey] = useState('')
  const [profileValue, setProfileValue] = useState('')
  const [profileCategory, setProfileCategory] = useState<ProfileCategory>('general')
  const [isClearProfileModalOpen, setIsClearProfileModalOpen] = useState(false)

  // State tab Quyền thao tác / Allowlist (FR-10 / UC-09)
  const [editingAllowlistId, setEditingAllowlistId] = useState<string | undefined>(undefined)
  const [allowName, setAllowName] = useState('')
  const [allowKind, setAllowKind] = useState<AllowlistTargetKind>('url')
  const [allowTarget, setAllowTarget] = useState('')
  const [allowAliases, setAllowAliases] = useState('')

  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen)
    if (isOpen) {
      setRendered(true)
      setIsClosing(false)
    } else if (rendered) {
      setIsClosing(true)
    }
  }

  if (settingsState.settings.model !== prevModelProp) {
    setPrevModelProp(settingsState.settings.model)
    setCustomModelInput(settingsState.settings.model)
  }

  const { refreshModels } = settingsState
  useEffect(() => {
    if (!isOpen) return
    void refreshModels()
  }, [isOpen, refreshModels])

  const handleAnimationEnd = (e: React.AnimationEvent): void => {
    if (e.target === e.currentTarget && isClosing) {
      setRendered(false)
      setIsClosing(false)
    }
  }

  if (!rendered) {
    return null
  }

  const showSavedToast = (msg: string): void => {
    setSavedFeedback(msg)
    setTimeout(() => {
      setSavedFeedback((current) => (current === msg ? null : current))
    }, 2600)
  }

  const { settings, models } = settingsState

  const modelOptions: GlassSelectOption<string>[] = models.map((item) => ({
    value: item.name,
    label: item.name,
    description: item.installed ? 'Đã cài trong Ollama' : 'Mô hình đề xuất'
  }))

  if (!modelOptions.some((opt) => opt.value === settings.model)) {
    modelOptions.unshift({
      value: settings.model,
      label: settings.model,
      description: 'Đang cấu hình'
    })
  }

  const handleThemeChange = async (theme: ThemeMode): Promise<void> => {
    setValidationMsg(null)
    const ok = await settingsState.updateSettings({ theme })
    if (ok) {
      showSavedToast(`Đã chuyển sang giao diện ${theme === 'light' ? 'Sáng' : 'Tối'}.`)
    }
  }

  const handleModelSelect = async (model: string): Promise<void> => {
    setValidationMsg(null)
    setCustomModelInput(model)
    const ok = await settingsState.updateSettings({ model })
    if (ok) {
      showSavedToast(`Đã chọn mô hình ${model}.`)
    }
  }

  const handleApplyCustomModel = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const trimmed = customModelInput.trim()
    if (!isValidModelName(trimmed)) {
      setValidationMsg(
        'Tên mô hình không hợp lệ (2–80 ký tự, chỉ gồm chữ, số, dấu chấm, gạch ngang, gạch dưới và ":").'
      )
      return
    }
    setValidationMsg(null)
    const ok = await settingsState.updateSettings({ model: trimmed })
    if (ok) {
      showSavedToast(`Đã áp dụng mô hình ${trimmed}.`)
    }
  }

  const handleTogglePersistence = async (): Promise<void> => {
    setValidationMsg(null)
    const nextVal = !settings.chatPersistence
    const ok = await settingsState.updateSettings({ chatPersistence: nextVal })
    if (ok) {
      showSavedToast(nextVal ? 'Đã bật lưu lịch sử hội thoại.' : 'Đã tắt lưu lịch sử hội thoại.')
    }
  }

  const handleAvatarModeChange = async (avatarMode: AvatarMode): Promise<void> => {
    setValidationMsg(null)
    const ok = await settingsState.updateSettings({ avatarMode })
    if (ok) {
      const label = AVATAR_MODES.find((m) => m.value === avatarMode)?.label || avatarMode
      showSavedToast(`Đã chuyển Avatar sang chế độ "${label}".`)
    }
  }

  const handleResetDefaults = async (): Promise<void> => {
    setValidationMsg(null)
    const ok = await settingsState.resetSettings()
    if (ok) {
      showSavedToast('Đã khôi phục toàn bộ cấu hình mặc định.')
    }
  }

  const handleSaveProfileItem = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const cleanKey = profileKey.trim()
    const cleanVal = profileValue.trim()
    if (!cleanKey || !cleanVal) {
      setValidationMsg('Vui lòng nhập đầy đủ cả khóa và giá trị thông tin hồ sơ.')
      return
    }
    setValidationMsg(null)
    const ok = await profileState.upsertItem({
      key: cleanKey,
      value: cleanVal,
      category: profileCategory,
      enabled: true
    })
    if (ok) {
      setProfileKey('')
      setProfileValue('')
      showSavedToast(`Đã lưu thông tin "${cleanKey}" vào hồ sơ cá nhân.`)
    }
  }

  const handleConfirmClearAllProfile = async (): Promise<void> => {
    setIsClearProfileModalOpen(false)
    const ok = await profileState.clearAll()
    if (ok) {
      showSavedToast('Đã xóa toàn bộ thông tin hồ sơ khỏi bộ nhớ và prompt.')
    }
  }

  const resetAllowlistForm = (): void => {
    setEditingAllowlistId(undefined)
    setAllowName('')
    setAllowKind('url')
    setAllowTarget('')
    setAllowAliases('')
  }

  const handleSaveAllowlistEntry = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    const cleanName = allowName.trim()
    if (!cleanName) {
      setValidationMsg('Vui lòng nhập tên hiển thị cho mục allowlist.')
      return
    }

    try {
      if (allowKind === 'url') {
        validateAllowlistUrl(allowTarget)
      } else {
        validateAllowlistAppPath(allowTarget)
      }
    } catch (err: unknown) {
      setValidationMsg(err instanceof Error ? err.message : 'Đích mở trong allowlist không hợp lệ.')
      return
    }

    setValidationMsg(null)
    allowlistState.clearError()

    const aliasArr = allowAliases
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    const ok = await allowlistState.upsertEntry({
      ...(editingAllowlistId ? { id: editingAllowlistId } : {}),
      name: cleanName,
      kind: allowKind,
      target: allowTarget.trim(),
      aliases: aliasArr,
      enabled: true
    })

    if (ok) {
      showSavedToast(
        editingAllowlistId
          ? `Đã cập nhật "${cleanName}" trong allowlist.`
          : `Đã thêm "${cleanName}" vào allowlist.`
      )
      resetAllowlistForm()
    }
  }

  const handleResetConfirmations = async (): Promise<void> => {
    setValidationMsg(null)
    const ok = await allowlistState.resetConfirmations()
    if (ok) {
      showSavedToast('Đã đặt lại ghi nhớ xác nhận lần đầu cho toàn bộ mục.')
    }
  }

  return (
    <>
      <div
        className={`drawer-overlay ${isClosing ? 'closing' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className={`settings-drawer ${isClosing ? 'closing' : ''}`}
        aria-label="Cài đặt hệ thống"
        onAnimationEnd={handleAnimationEnd}
      >
        <div className="drawer-header">
          <div className="drawer-title-group">
            <h2 className="drawer-title">Cài đặt</h2>
          </div>
          <button
            type="button"
            className="drawer-close-btn"
            onClick={onClose}
            title="Đóng cài đặt"
            aria-label="Đóng"
          >
            <svg
              viewBox="0 0 24 24"
              width="15"
              height="15"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="settings-tabs" role="tablist" aria-label="Danh mục cài đặt">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'general'}
            className={`settings-tab-btn ${activeTab === 'general' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('general')
              setValidationMsg(null)
            }}
          >
            Cấu hình
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'profile'}
            className={`settings-tab-btn ${activeTab === 'profile' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('profile')
              setValidationMsg(null)
            }}
          >
            Hồ sơ ({profileState.items.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'permissions'}
            className={`settings-tab-btn ${activeTab === 'permissions' ? 'is-active' : ''}`}
            onClick={() => {
              setActiveTab('permissions')
              setValidationMsg(null)
            }}
          >
            Quyền ({allowlistState.entries.length})
          </button>
        </div>

        <div className="settings-scroll-body">
          {(validationMsg || settingsState.error || profileState.error || allowlistState.error) && (
            <div className="settings-feedback-banner is-error" role="alert">
              {validationMsg || settingsState.error || profileState.error || allowlistState.error}
            </div>
          )}

          {(savedFeedback || allowlistState.actionFeedback) &&
            !validationMsg &&
            !settingsState.error &&
            !profileState.error &&
            !allowlistState.error && (
              <div className="settings-feedback-banner is-success" role="status">
                {savedFeedback || allowlistState.actionFeedback}
              </div>
            )}

          {activeTab === 'general' && (
            <>
              {/* 1. Giao diện Sáng / Tối */}
              <section className="settings-section-card" aria-label="Giao diện hiển thị">
                <div className="settings-section-header">
                  <h3 className="settings-section-title">Giao diện</h3>
                </div>
                <p className="settings-section-desc">
                  Chọn nền tối dịu mắt hoặc nền sáng ban ngày theo phong cách Matte Gravity Glass.
                </p>
                <div className="settings-segmented" role="radiogroup" aria-label="Chế độ giao diện">
                  {THEME_MODES.map((mode) => (
                    <button
                      key={mode.value}
                      type="button"
                      role="radio"
                      aria-checked={settings.theme === mode.value}
                      className={`settings-segment-btn ${settings.theme === mode.value ? 'is-active' : ''}`}
                      onClick={() => void handleThemeChange(mode.value)}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* 2. Chọn mô hình AI cục bộ */}
              <section className="settings-section-card" aria-label="Mô hình AI cục bộ">
                <div className="settings-section-header">
                  <h3 className="settings-section-title">Mô hình AI (Ollama)</h3>
                  <button
                    type="button"
                    className="task-mini-btn"
                    onClick={() => void settingsState.refreshModels()}
                    title="Làm mới danh sách mô hình từ Ollama"
                  >
                    Làm mới
                  </button>
                </div>
                <p className="settings-section-desc">
                  Chọn mô hình đã tải trong Ollama hoặc nhập tên mô hình tùy chỉnh để sử dụng ngay.
                </p>
                <GlassSelect
                  value={settings.model}
                  options={modelOptions}
                  onChange={(val) => void handleModelSelect(val)}
                  ariaLabel="Chọn mô hình Ollama"
                  accentTone="emerald"
                  menuWidth={260}
                />
                <form
                  className="settings-model-custom-row"
                  onSubmit={(e) => void handleApplyCustomModel(e)}
                >
                  <input
                    type="text"
                    className="glass-input"
                    value={customModelInput}
                    onChange={(e) => {
                      setCustomModelInput(e.target.value)
                      if (validationMsg) setValidationMsg(null)
                    }}
                    placeholder="Ví dụ: qwen3:1.7b"
                    aria-label="Nhập tên mô hình Ollama tùy chỉnh"
                    maxLength={80}
                  />
                  <button type="submit" className="settings-secondary-btn">
                    Áp dụng
                  </button>
                </form>
              </section>

              {/* 3. Lưu lịch sử hội thoại */}
              <section className="settings-section-card" aria-label="Lưu lịch sử hội thoại">
                <div className="settings-section-header">
                  <h3 className="settings-section-title">Lưu lịch sử hội thoại</h3>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={settings.chatPersistence}
                    aria-label="Bật hoặc tắt lưu lịch sử hội thoại"
                    className={`glass-switch-row ${settings.chatPersistence ? 'is-on' : ''}`}
                    onClick={() => void handleTogglePersistence()}
                  >
                    <span className="glass-switch-track">
                      <span className="glass-switch-knob" />
                    </span>
                  </button>
                </div>
                <p className="settings-section-desc">
                  {settings.chatPersistence
                    ? 'Đang bật: tin nhắn được lưu cục bộ trong SQLite để xem lại sau khi mở lại ứng dụng.'
                    : 'Đang tắt (Chat tạm thời): tin nhắn mới không được ghi xuống cơ sở dữ liệu.'}
                </p>
              </section>

              {/* 4. Chế độ Avatar */}
              <section className="settings-section-card" aria-label="Hiển thị Avatar">
                <div className="settings-section-header">
                  <h3 className="settings-section-title">Hiển thị Avatar</h3>
                </div>
                <p className="settings-section-desc">
                  Chuyển sang ảnh tĩnh hoặc tắt để giảm tải GPU/CPU khi cần tối ưu tài nguyên.
                </p>
                <div
                  className="settings-segmented"
                  role="radiogroup"
                  aria-label="Chế độ hiển thị Avatar"
                >
                  {AVATAR_MODES.map((mode) => (
                    <button
                      key={mode.value}
                      type="button"
                      role="radio"
                      aria-checked={settings.avatarMode === mode.value}
                      className={`settings-segment-btn ${settings.avatarMode === mode.value ? 'is-active' : ''}`}
                      onClick={() => void handleAvatarModeChange(mode.value)}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </section>

              <div className="settings-footer-actions">
                <button
                  type="button"
                  className="settings-secondary-btn"
                  onClick={() => void handleResetDefaults()}
                  disabled={settingsState.isSaving}
                >
                  Khôi phục mặc định
                </button>
              </div>
            </>
          )}

          {activeTab === 'profile' && (
            <>
              <section className="settings-section-card" aria-label="Thêm thông tin hồ sơ">
                <div className="settings-section-header">
                  <h3 className="settings-section-title">Hồ sơ cá nhân (Khóa – Giá trị)</h3>
                </div>
                <p className="settings-section-desc">
                  Các mục đang bật sẽ được đưa vào ngữ cảnh AI dưới dạng dữ liệu tham khảo để cá
                  nhân hóa phản hồi. Mục bị tắt hoặc xóa sẽ không còn trong prompt.
                </p>
                <form
                  className="settings-form-stack"
                  onSubmit={(e) => void handleSaveProfileItem(e)}
                >
                  <input
                    type="text"
                    className="glass-input"
                    value={profileKey}
                    onChange={(e) => {
                      setProfileKey(e.target.value)
                      if (validationMsg) setValidationMsg(null)
                    }}
                    placeholder="Khóa (ví dụ: Họ tên, Ngành học, Sở thích...)"
                    maxLength={80}
                    aria-label="Khóa thông tin hồ sơ"
                  />
                  <input
                    type="text"
                    className="glass-input"
                    value={profileValue}
                    onChange={(e) => {
                      setProfileValue(e.target.value)
                      if (validationMsg) setValidationMsg(null)
                    }}
                    placeholder="Giá trị thông tin..."
                    maxLength={500}
                    aria-label="Giá trị thông tin hồ sơ"
                  />
                  <div className="settings-footer-actions">
                    <GlassSelect
                      value={profileCategory}
                      options={PROFILE_CATEGORY_OPTIONS}
                      onChange={setProfileCategory}
                      ariaLabel="Danh mục hồ sơ"
                      compact={true}
                      menuWidth={170}
                    />
                    <button type="submit" className="glass-primary-btn">
                      Lưu mục
                    </button>
                  </div>
                </form>
              </section>

              <div className="settings-footer-actions">
                <span className="settings-section-desc">
                  Đang dùng: {profileState.items.filter((i) => i.enabled).length}/
                  {profileState.items.length} mục
                </span>
                {profileState.items.length > 0 && (
                  <button
                    type="button"
                    className="settings-secondary-btn danger"
                    onClick={() => setIsClearProfileModalOpen(true)}
                  >
                    Xóa toàn bộ
                  </button>
                )}
              </div>

              {profileState.items.length === 0 ? (
                <div className="drawer-empty-state">
                  <p className="empty-drawer-text">
                    Chưa có thông tin hồ sơ cá nhân nào. Thêm khóa và giá trị ở trên để Sinon ghi
                    nhớ thông tin bạn muốn chia sẻ.
                  </p>
                </div>
              ) : (
                <div className="settings-items-list">
                  {profileState.items.map((item) => (
                    <div
                      key={item.id}
                      className={`settings-item-card ${item.enabled ? '' : 'is-disabled'}`}
                    >
                      <div className="settings-item-top">
                        <div className="settings-item-main">
                          <div className="settings-item-key">{item.key}</div>
                          <div className="settings-item-value">{item.value}</div>
                        </div>
                        <div className="settings-item-actions">
                          <button
                            type="button"
                            className="task-icon-btn"
                            onClick={() => {
                              setProfileKey(item.key)
                              setProfileValue(item.value)
                              setProfileCategory(item.category)
                            }}
                            title="Nạp vào form để sửa"
                            aria-label={`Sửa ${item.key}`}
                          >
                            <svg
                              viewBox="0 0 24 24"
                              width="14"
                              height="14"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            className="task-icon-btn danger"
                            onClick={() => void profileState.deleteItem(item.id)}
                            title="Xóa mục này"
                            aria-label={`Xóa ${item.key}`}
                          >
                            <svg
                              viewBox="0 0 24 24"
                              width="14"
                              height="14"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <polyline points="3 6 5 6 21 6" />
                              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                              <path d="M10 11v6" />
                              <path d="M14 11v6" />
                            </svg>
                          </button>
                        </div>
                      </div>
                      <div className="settings-item-meta">
                        <span className="settings-meta-badge">
                          {PROFILE_CATEGORY_LABELS[item.category]}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.enabled}
                          className={`glass-switch-row ${item.enabled ? 'is-on' : ''}`}
                          onClick={() => void profileState.toggleItem(item.id, !item.enabled)}
                        >
                          <span className="glass-switch-track">
                            <span className="glass-switch-knob" />
                          </span>
                          <span className="glass-switch-label">
                            {item.enabled ? 'Đưa vào prompt' : 'Đang ẩn'}
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === 'permissions' && (
            <>
              <section className="settings-section-card" aria-label="Chỉnh sửa danh sách Allowlist">
                <div className="settings-section-header">
                  <h3 className="settings-section-title">
                    {editingAllowlistId ? 'Sửa mục Allowlist' : 'Thêm vào Allowlist (FR-10)'}
                  </h3>
                </div>
                <p className="settings-section-desc">
                  PVA chỉ mở các website HTTPS (https://) và ứng dụng Windows (.exe) có trong tệp
                  allowlist.json. Mục mở lần đầu sẽ hỏi xác nhận trước khi chạy.
                </p>
                <form
                  className="settings-form-stack"
                  onSubmit={(e) => void handleSaveAllowlistEntry(e)}
                >
                  <div className="settings-segmented" role="radiogroup" aria-label="Loại mục mở">
                    <button
                      type="button"
                      role="radio"
                      aria-checked={allowKind === 'url'}
                      className={`settings-segment-btn ${allowKind === 'url' ? 'is-active' : ''}`}
                      onClick={() => {
                        setAllowKind('url')
                        setValidationMsg(null)
                      }}
                    >
                      Website (https://)
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={allowKind === 'app'}
                      className={`settings-segment-btn ${allowKind === 'app' ? 'is-active' : ''}`}
                      onClick={() => {
                        setAllowKind('app')
                        setValidationMsg(null)
                      }}
                    >
                      Ứng dụng (.exe)
                    </button>
                  </div>

                  <input
                    type="text"
                    className="glass-input"
                    value={allowName}
                    onChange={(e) => {
                      setAllowName(e.target.value)
                      if (validationMsg) setValidationMsg(null)
                    }}
                    placeholder="Tên hiển thị (ví dụ: YouTube, Notepad...)"
                    maxLength={80}
                    aria-label="Tên hiển thị mục allowlist"
                  />

                  <input
                    type="text"
                    className="glass-input"
                    value={allowTarget}
                    onChange={(e) => {
                      setAllowTarget(e.target.value)
                      if (validationMsg) setValidationMsg(null)
                    }}
                    placeholder={
                      allowKind === 'url'
                        ? 'https://www.youtube.com'
                        : 'notepad.exe hoặc C:\\...\\app.exe'
                    }
                    aria-label="Đường dẫn hoặc URL đích"
                  />

                  <input
                    type="text"
                    className="glass-input"
                    value={allowAliases}
                    onChange={(e) => setAllowAliases(e.target.value)}
                    placeholder="Từ khóa gọi nhanh, cách nhau dấu phẩy (yt, youtube.com)"
                    aria-label="Từ khóa gọi nhanh"
                  />

                  <div className="settings-footer-actions">
                    {editingAllowlistId ? (
                      <button
                        type="button"
                        className="settings-secondary-btn"
                        onClick={() => {
                          resetAllowlistForm()
                          setValidationMsg(null)
                        }}
                      >
                        Hủy sửa
                      </button>
                    ) : (
                      <span />
                    )}
                    <button type="submit" className="glass-primary-btn">
                      {editingAllowlistId ? 'Cập nhật mục' : 'Thêm vào Allowlist'}
                    </button>
                  </div>
                </form>
              </section>

              <div className="settings-footer-actions">
                <span className="settings-section-desc">
                  Tổng: {allowlistState.entries.length} mục
                </span>
                <button
                  type="button"
                  className="settings-secondary-btn"
                  onClick={() => void handleResetConfirmations()}
                >
                  Đặt lại xác nhận lần đầu
                </button>
              </div>

              {allowlistState.entries.length === 0 ? (
                <div className="drawer-empty-state">
                  <p className="empty-drawer-text">
                    Danh sách allowlist đang trống. Thêm website HTTPS hoặc ứng dụng .exe ở trên.
                  </p>
                </div>
              ) : (
                <div className="settings-items-list">
                  {allowlistState.entries.map((entry) => (
                    <div
                      key={entry.id}
                      className={`settings-item-card ${entry.enabled ? '' : 'is-disabled'}`}
                    >
                      <div className="settings-item-top">
                        <div className="settings-item-main">
                          <div className="settings-item-key">{entry.name}</div>
                          <div className="settings-item-value">{entry.target}</div>
                        </div>
                        <div className="settings-item-actions">
                          <button
                            type="button"
                            className="task-mini-btn"
                            onClick={() => void allowlistState.requestOpen(entry.id)}
                            disabled={!entry.enabled}
                            title="Mở thử qua PermissionGuard"
                          >
                            Mở thử
                          </button>
                          <button
                            type="button"
                            className="task-icon-btn"
                            onClick={() => {
                              setEditingAllowlistId(entry.id)
                              setAllowName(entry.name)
                              setAllowKind(entry.kind)
                              setAllowTarget(entry.target)
                              setAllowAliases(entry.aliases.join(', '))
                              setValidationMsg(null)
                            }}
                            title="Sửa mục allowlist"
                            aria-label={`Sửa ${entry.name}`}
                          >
                            <svg
                              viewBox="0 0 24 24"
                              width="14"
                              height="14"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            className="task-icon-btn danger"
                            onClick={() => void allowlistState.deleteEntry(entry.id)}
                            title="Xóa khỏi allowlist"
                            aria-label={`Xóa ${entry.name}`}
                          >
                            <svg
                              viewBox="0 0 24 24"
                              width="14"
                              height="14"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <polyline points="3 6 5 6 21 6" />
                              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                              <path d="M10 11v6" />
                              <path d="M14 11v6" />
                            </svg>
                          </button>
                        </div>
                      </div>
                      <div className="settings-item-meta">
                        <span className="settings-meta-badge">
                          {entry.kind === 'url' ? 'Website' : 'Ứng dụng'}
                        </span>
                        <span
                          className={`settings-meta-badge ${entry.confirmed ? 'is-confirmed' : 'is-pending'}`}
                        >
                          {entry.confirmed ? 'Đã xác nhận' : 'Hỏi lần đầu'}
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={entry.enabled}
                          className={`glass-switch-row ${entry.enabled ? 'is-on' : ''}`}
                          onClick={() =>
                            void allowlistState.upsertEntry({
                              ...entry,
                              enabled: !entry.enabled
                            })
                          }
                        >
                          <span className="glass-switch-track">
                            <span className="glass-switch-knob" />
                          </span>
                          <span className="glass-switch-label">
                            {entry.enabled ? 'Cho phép' : 'Đang tắt'}
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </aside>

      <ConfirmModal
        isOpen={isClearProfileModalOpen}
        title="Xóa toàn bộ hồ sơ?"
        message="Bạn có chắc muốn xóa tất cả thông tin hồ sơ cá nhân?"
        subMessage="Mọi dữ liệu hồ sơ sẽ bị xóa vĩnh viễn và không còn xuất hiện trong prompt gửi cho AI."
        confirmText="Xóa toàn bộ"
        cancelText="Hủy"
        isDanger={true}
        onConfirm={() => void handleConfirmClearAllProfile()}
        onCancel={() => setIsClearProfileModalOpen(false)}
      />
    </>
  )
}
