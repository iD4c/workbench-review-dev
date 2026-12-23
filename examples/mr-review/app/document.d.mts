/** 构建和导出使用同一个无外部资源的网页模板。 */
export function documentHTML(input: { data: unknown; styles: string; script: string; policy: string }): string
/** 将任意数据序列化为页面中的纯 JSON 文本。 */
export function embeddedJson(data: unknown): string
