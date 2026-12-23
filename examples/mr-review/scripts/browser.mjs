import { chromium } from 'playwright-core'

/** 复用现有浏览器，演示和测试都不会自动下载浏览器。 */
export async function openBrowser() {
  const { BROWSER, BROWSER_PATH } = process.env
  if (BROWSER_PATH) return chromium.launch({ executablePath: BROWSER_PATH })
  const channels = BROWSER ? [BROWSER] : ['msedge', 'chrome', 'chromium']
  const errors = []
  for (const channel of channels) {
    try {
      return await chromium.launch({ channel })
    } catch (error) {
      errors.push(channel + ' · ' + error.message.split('\n')[0])
    }
  }
  throw Error(errors.join('\n') + '\n请用 BROWSER_PATH 指向已安装的 Chromium 或 Chrome 可执行文件。')
}
