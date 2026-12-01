import { describe, it, expect, vi } from 'vitest'
import { WindowsLauncher } from './WindowsLauncher'
import { ValidationError } from '../../core/models/ModelError'

describe('WindowsLauncher Adapter (execFile shell:false & HTTPS-only)', () => {
  it('chỉ cho phép mở URL https:// và từ chối http://, file://, javascript:', async () => {
    const openExternalFn = vi.fn().mockResolvedValue(undefined)
    const launcher = new WindowsLauncher({ openExternalFn })

    await launcher.openUrl('https://github.com/openai')
    expect(openExternalFn).toHaveBeenCalledWith('https://github.com/openai')

    await expect(launcher.openUrl('http://example.com')).rejects.toThrow(ValidationError)
    await expect(launcher.openUrl('file:///C:/Windows/win.ini')).rejects.toThrow(ValidationError)
    await expect(launcher.openUrl('javascript:alert(1)')).rejects.toThrow(ValidationError)
    expect(openExternalFn).toHaveBeenCalledTimes(1)
  })

  it('gọi execFile với shell: false và từ chối mọi tệp không phải .exe hoặc chứa ký tự shell', async () => {
    const execFileFn = vi.fn((_file, _args, _opts, cb) => {
      cb(null)
    })
    const launcher = new WindowsLauncher({
      execFileFn,
      existsSyncFn: () => true
    })

    await launcher.launchApp('notepad.exe', ['notes.txt'])
    expect(execFileFn).toHaveBeenCalledTimes(1)
    expect(execFileFn).toHaveBeenCalledWith(
      'notepad.exe',
      ['notes.txt'],
      expect.objectContaining({ shell: false }),
      expect.any(Function)
    )

    await expect(launcher.launchApp('cmd.exe', ['/c', 'dir & whoami'])).rejects.toThrow(
      ValidationError
    )
    await expect(launcher.launchApp('script.bat')).rejects.toThrow(ValidationError)
    await expect(launcher.launchApp('script.ps1')).rejects.toThrow(ValidationError)
    await expect(launcher.launchApp('notepad.exe && calc.exe')).rejects.toThrow(ValidationError)
  })

  it('báo lỗi thân thiện khi đường dẫn tuyệt đối của ứng dụng không tồn tại trên máy', async () => {
    const execFileFn = vi.fn()
    const launcher = new WindowsLauncher({
      execFileFn,
      existsSyncFn: () => false
    })

    await expect(launcher.launchApp('C:\\Missing\\app.exe')).rejects.toThrow(
      'Ứng dụng chưa được cài đặt'
    )
    expect(execFileFn).not.toHaveBeenCalled()
  })
})
