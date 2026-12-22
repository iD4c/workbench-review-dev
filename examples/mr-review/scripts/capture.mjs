/**
 * 从已操作到同一步的 Playwright 元素采集多版图像和读数。
 * 调用者决定如何启动页面，报告中没有可执行的业务脚本。
 */
export async function captureStep(label, targets, { read, timeout = 8000 } = {}) {
  const actual = {},
    images = {},
    notices = []
  /** 各版分开采集，读数与截图分别保留，失败时仅需重试对应项。 */
  async function sample([version, locator]) {
    /** 将失败定位到步骤和版本，具体的测试日志留在本地终端。 */
    function missed(operation, error) {
      console.warn(label, version, operation, error.message)
      notices.push(label + ' · ' + version + ' 未能' + operation + '，请检查目标元素、就绪条件和运行日志。')
    }
    try {
      await locator.waitFor({ state: 'visible', timeout })
      await locator.evaluate(
        async (element) => {
          const doc = element.ownerDocument
          await doc.fonts?.ready
          await new Promise((done) => doc.defaultView.requestAnimationFrame(done))
        },
        undefined,
        { timeout },
      )
    } catch (error) {
      missed('定位可见组件', error)
      return
    }
    try {
      const png = await locator.screenshot({ type: 'png', animations: 'disabled', timeout })
      images[version] = 'data:image/png;base64,' + png.toString('base64')
    } catch (error) {
      missed('保存截图', error)
    }
    try {
      const value = read ? await read(locator, version) : await locator.innerText({ timeout })
      if (value !== undefined) actual[version] = value
    } catch (error) {
      missed('读取界面值', error)
    }
  }
  await Promise.all(Object.entries(targets).map(sample))
  return { label, actual, images, ...(notices.length ? { note: notices.join(' ') } : {}) }
}
