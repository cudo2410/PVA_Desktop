import { execFile } from 'child_process'
import type { ChildProcess, ExecFileOptions } from 'child_process'
import { existsSync } from 'fs'
import { isAbsolute } from 'path'
import {
  validateAllowlistAppPath,
  validateAllowlistArgs,
  validateAllowlistUrl
} from '../../core/models/Allowlist'
import { ValidationError } from '../../core/models/ModelError'
import type { TargetLauncher } from '../../core/ports/TargetLauncher'

export type ExecFileLike = (
  file: string,
  args: readonly string[],
  options: ExecFileOptions,
  callback: (error: Error | null) => void
) => ChildProcess | void

export interface WindowsLauncherOptions {
  execFileFn?: ExecFileLike
  openExternalFn?: (url: string) => Promise<void>
  existsSyncFn?: (targetPath: string) => boolean
  env?: NodeJS.ProcessEnv
}

function expandEnvVars(rawPath: string, env: NodeJS.ProcessEnv): string {
  return rawPath.replace(/%([^%]+)%/g, (full, varName: string) => {
    const found = env[varName]
    return found !== undefined ? found : full
  })
}

async function defaultOpenExternal(url: string): Promise<void> {
  const { shell } = await import('electron')
  await shell.openExternal(url)
}

export class WindowsLauncher implements TargetLauncher {
  private readonly execFileFn: ExecFileLike
  private readonly openExternalFn: (url: string) => Promise<void>
  private readonly existsSyncFn: (targetPath: string) => boolean
  private readonly env: NodeJS.ProcessEnv

  constructor(options?: WindowsLauncherOptions) {
    this.execFileFn =
      options?.execFileFn ??
      ((file, args, opts, cb) =>
        execFile(file, [...args], opts, (err) => {
          cb(err)
        }))
    this.openExternalFn = options?.openExternalFn ?? defaultOpenExternal
    this.existsSyncFn = options?.existsSyncFn ?? existsSync
    this.env = options?.env ?? process.env
  }

  async openUrl(url: string): Promise<void> {
    let safeUrl: string
    try {
      safeUrl = validateAllowlistUrl(url)
    } catch (err: unknown) {
      if (err instanceof ValidationError) throw err
      throw new ValidationError('Chỉ cho phép mở URL HTTPS hợp lệ.')
    }

    await this.openExternalFn(safeUrl)
  }

  async launchApp(executablePath: string, args: readonly string[] = []): Promise<void> {
    const validatedRaw = validateAllowlistAppPath(executablePath)
    const expanded = expandEnvVars(validatedRaw, this.env)
    const safePath = validateAllowlistAppPath(expanded)
    const safeArgs = validateAllowlistArgs(args) ?? []

    if (
      (isAbsolute(safePath) || safePath.includes('\\') || safePath.includes('/')) &&
      !this.existsSyncFn(safePath)
    ) {
      throw new Error(
        `Ứng dụng chưa được cài đặt hoặc không tìm thấy tệp thực thi tại: ${safePath}`
      )
    }

    await new Promise<void>((resolve, reject) => {
      let settled = false
      const settleResolve = (): void => {
        if (!settled) {
          settled = true
          resolve()
        }
      }
      const settleReject = (err: Error): void => {
        if (!settled) {
          settled = true
          reject(new Error(`Không thể mở ứng dụng "${safePath}": ${err.message}`))
        }
      }

      const child = this.execFileFn(
        safePath,
        safeArgs,
        { shell: false, windowsHide: false },
        (err) => {
          if (err) {
            settleReject(err)
          } else {
            settleResolve()
          }
        }
      )

      if (child && typeof child.once === 'function') {
        child.once('error', (err: Error) => settleReject(err))
        child.once('spawn', () => {
          if (typeof child.unref === 'function') {
            child.unref()
          }
          settleResolve()
        })
      }
    })
  }
}
