/** 将输入限制在脚本标签内部的 JSON 文本中，网页生成、导出与命令行使用同一转义规则。 */
export function embeddedJson(data) {
  return JSON.stringify(data).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e').replaceAll('&', '\\u0026')
}
/** 同一个文件里保留运行程序、样式、数据和浏览器的加载限制。 */
export function documentHTML({ data, styles, script, policy }) {
  const json = embeddedJson(data)
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="referrer" content="no-referrer">
<meta id="policy" http-equiv="Content-Security-Policy" content="${policy}">
<title>审阅台</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%23087e65'/%3E%3Cpath d='M10 7v18M22 7v5C22 17 10 14 10 23' fill='none' stroke='white' stroke-width='3' stroke-linecap='round'/%3E%3C/svg%3E">
<style id="skin">${styles}</style>
</head>
<body>
<div id="app"></div><noscript>请在启用 JavaScript 的浏览器中打开本地网页。</noscript>
<script id="reports" type="application/json">${json}</script>
<script id="runtime">${script}</script>
</body>
</html>`
}
