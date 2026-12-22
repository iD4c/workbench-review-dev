# 前端实测

先追到用户能看到的页面和触发动作。改在接口、状态或排序函数里，也可能改变按钮、金额或消息顺序。可以复用同一版本、同一输入的已有截图。不要仅凭扩展名决定是否渲染。

1. **运行原页面。** 在隔离目录准备共同基线和末版，优先使用原项目的开发入口、浏览器测试或 Storybook。整站依赖登录或后端时，直接挂载两版原始组件和原样式，给接口提供相同的本地测试数据。注明模拟边界。不要按理解手绘替代界面。仅运行获准在本机执行的代码，不使用生产账号或真实写操作。
2. **在浏览器里操作。** 两版采用相同视口、语言、主题、时钟和输入。等内容就绪，拍到真正变动的区域。交互改动覆盖操作前、触发后和关键过渡状态。弹层可能在父组件外，取景时带上弹层。布局、换行或溢出问题补一组窄屏。关键动画按同一时点暂停取样。
3. **同时记录画面和事实。** 从可见文字、顺序、边界或实际样式读取结果。颜色和尺寸变化别只比较文本。无独立预期就只描述观察。核对截图确实包含目标，避开不相关的私人内容。看不到组件时换挂载方式或补测失败的一侧。若仍受限，在 `method` 说明版本、失败位置、尝试和未验证范围，保留能拿到的证据。DOM 测试和模拟页面不能标成原页面实拍。

## 写入审阅台

有 Playwright 时，使用[截图工具](../scripts/capture.mjs)。浏览器由原项目测试或本次隔离脚本启动。下面的两页已经用同样的数据打开目标菜单，`exampleDir` 为 `examples/mr-review` 的绝对路径。

```js
import { pathToFileURL } from 'node:url'
const { captureStep } = await import(pathToFileURL(exampleDir + '/scripts/capture.mjs').href)
// 用原页面的定位器截取当前一步，返回值可直接放进 steps。
const step = await captureStep('展开菜单', {
  before: basePage.getByRole('menu'),
  after: headPage.getByRole('menu'),
}, {
  read: menu => menu.getByRole('menuitem').allInnerTexts()
})
```

`read` 可省略，默认读取区域显示的文字。有别的浏览器工具时也可以直接给 `images` 提供 JSON 所在目录下的相对路径，和 `before`、`after` 放在同一步。只有一版拍到时保留那一版。多步按真实操作顺序写。下例只示意数据形状。

```json
{
  "method": "在浏览器中分别挂载两版原菜单组件，用同一份本地目录数据展开。",
  "scenarios": [{
    "id": "menu", "label": "模型菜单",
    "steps": [{
      "label": "展开菜单",
      "images": {"before": "images/old.png", "after": "images/new.png"},
      "before": ["甲", "乙"], "after": ["甲", "乙", "丙"]
    }]
  }]
}
```

用 `--evidence` 合并截图与实际提交，或用 `render.mjs` 渲染完整报告。首屏优先放与结论相关的双版本画面。可用 `initial` 指定场景和步骤，例如 `{"case":"menu","step":2,"mode":"versions"}`。交付前打开 HTML，确认两列分别是对应版本、图片能放大、关键步骤能切换。交付时说明这是全页面还是组件实测，并给出直达画面的链接。
