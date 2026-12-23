import type { ReviewSpec } from '../lib/index.js'
/** 读取一份 JSON 或 Git 补丁文件以及所引用的本地图片。 */
export declare function readInput(file: string): unknown[]
/** 使用预编译模板直接输出一个可离线打开的单文件 HTML。 */
export declare function renderReports(input: ReviewSpec | ReviewSpec[] | { reviews: ReviewSpec[] }): string
