export interface TargetLauncher {
  openUrl(url: string): Promise<void>
  launchApp(executablePath: string, args?: readonly string[]): Promise<void>
}
