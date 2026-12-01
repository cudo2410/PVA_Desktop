import { ValidationError } from './ModelError'

export type AllowlistTargetKind = 'url' | 'app'

export interface AllowlistEntry {
  id: string
  name: string
  kind: AllowlistTargetKind
  target: string
  args?: string[]
  aliases: string[]
  enabled: boolean
}

export interface UpsertAllowlistEntryInput {
  id?: string
  name: string
  kind: AllowlistTargetKind
  target: string
  args?: string[]
  aliases?: string[]
  enabled?: boolean
}

const SHELL_METACHARS = ['&', '|', ';', '`', '$', '<', '>', '\r', '\n']
const UNSAFE_SCRIPT_EXTS = ['.bat', '.cmd', '.ps1', '.vbs', '.js', '.jse', '.wsf', '.msi', '.com']

function hasControlOrShellChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code < 0x20 || code === 0x7f) {
      return true
    }
    if (SHELL_METACHARS.includes(value[i])) {
      return true
    }
  }
  return false
}

export function isValidAllowlistKind(val: unknown): val is AllowlistTargetKind {
  return val === 'url' || val === 'app'
}

export function validateAllowlistUrl(rawUrl: unknown): string {
  if (typeof rawUrl !== 'string') {
    throw new ValidationError('Địa chỉ website không hợp lệ.')
  }
  const trimmed = rawUrl.trim()
  if (!trimmed || hasControlOrShellChar(trimmed) || /\s/.test(trimmed)) {
    throw new ValidationError('Địa chỉ website không được chứa khoảng trắng hoặc ký tự điều khiển.')
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new ValidationError(
      'Địa chỉ website không đúng định dạng URL (ví dụ: https://google.com).'
    )
  }

  if (parsed.protocol !== 'https:') {
    throw new ValidationError(
      'Chỉ cho phép mở liên kết sử dụng giao thức an toàn HTTPS (https://).'
    )
  }

  if (!parsed.hostname) {
    throw new ValidationError('Địa chỉ website thiếu tên miền hợp lệ.')
  }

  return parsed.toString()
}

export function validateAllowlistAppPath(rawPath: unknown): string {
  if (typeof rawPath !== 'string') {
    throw new ValidationError('Đường dẫn ứng dụng không hợp lệ.')
  }
  const trimmed = rawPath.trim().replace(/^"(.*)"$/, '$1')
  if (!trimmed) {
    throw new ValidationError('Đường dẫn hoặc tên tệp thực thi ứng dụng không được để trống.')
  }
  if (hasControlOrShellChar(trimmed)) {
    throw new ValidationError(
      'Đường dẫn ứng dụng chứa ký tự điều khiển hoặc ký tự shell không an toàn.'
    )
  }

  const lower = trimmed.toLowerCase()
  for (const ext of UNSAFE_SCRIPT_EXTS) {
    if (lower.endsWith(ext)) {
      throw new ValidationError(
        `Không cho phép thực thi tệp kịch bản (${ext}). Chỉ chấp nhận tệp .exe.`
      )
    }
  }

  if (!lower.endsWith('.exe')) {
    throw new ValidationError('Ứng dụng Windows được phép mở phải kết thúc bằng phần mở rộng .exe.')
  }

  return trimmed
}

export function validateAllowlistArgs(rawArgs?: unknown): string[] | undefined {
  if (rawArgs === undefined) return undefined
  if (!Array.isArray(rawArgs)) {
    throw new ValidationError('Tham số khởi chạy ứng dụng phải là danh sách chuỗi.')
  }
  const normalized: string[] = []
  for (const arg of rawArgs) {
    if (typeof arg !== 'string') {
      throw new ValidationError('Tham số khởi chạy ứng dụng phải là chuỗi.')
    }
    const clean = arg.trim()
    if (!clean) continue
    if (hasControlOrShellChar(clean)) {
      throw new ValidationError('Tham số khởi chạy chứa ký tự không an toàn.')
    }
    normalized.push(clean)
  }
  return normalized.length > 0 ? normalized : undefined
}

export function slugifyAllowlistId(raw: string): string {
  const normalized = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return normalized || `target-${Date.now()}`
}

export function normalizeAllowlistEntryInput(input: UpsertAllowlistEntryInput): AllowlistEntry {
  if (!input || typeof input !== 'object') {
    throw new ValidationError('Dữ liệu mục allowlist không hợp lệ.')
  }

  const name = typeof input.name === 'string' ? input.name.trim().replace(/\s+/g, ' ') : ''
  if (!name || name.length > 80) {
    throw new ValidationError('Tên mục trong allowlist phải từ 1 đến 80 ký tự.')
  }

  if (!isValidAllowlistKind(input.kind)) {
    throw new ValidationError('Loại mục trong allowlist chỉ nhận "url" hoặc "app".')
  }

  const target =
    input.kind === 'url'
      ? validateAllowlistUrl(input.target)
      : validateAllowlistAppPath(input.target)

  const args = input.kind === 'app' ? validateAllowlistArgs(input.args) : undefined

  const rawId = typeof input.id === 'string' && input.id.trim() ? input.id.trim() : name
  const id = slugifyAllowlistId(rawId)

  const aliasList = Array.isArray(input.aliases)
    ? input.aliases
        .map((a) => (typeof a === 'string' ? a.trim().toLowerCase() : ''))
        .filter(Boolean)
    : []

  if (!aliasList.includes(name.toLowerCase())) {
    aliasList.unshift(name.toLowerCase())
  }

  const uniqueAliases = Array.from(new Set(aliasList))

  return {
    id,
    name,
    kind: input.kind,
    target,
    ...(args ? { args } : {}),
    aliases: uniqueAliases,
    enabled: input.enabled === undefined ? true : Boolean(input.enabled)
  }
}
