import type { ReviewSpec, Source } from '../lib/index.js'

/** 采集参数使用项目本地 Git 和可选的已有测试数据，调用方决定如何保存。 */
export interface CollectOptions {
  repo?: string
  name?: string
  mr?: number | string
  base?: string
  head?: string
  merge?: string
  id?: string
  title?: string
  url?: string
  paths?: string[]
  data?: Partial<ReviewSpec>
}
/** 保留对照的精确基线、末版和 Git 原始补丁。 */
export declare function collect(
  options: CollectOptions,
): ReviewSpec & { id: string; base: string; head: string; patch: string }
/** 解析 evidence 文件旁的图片，相同内容只嵌入一份。 */
export declare function withAssets<T extends Partial<ReviewSpec>>(data: T, folder: string): T
/** 执行调用方提供的 Git 子命令并返回文本。 */
export declare function git(repo: string, ...args: string[]): string
/** 在本地仓库中找到版本对应的完整提交。 */
export declare function commit(repo: string, revision: string): string
/** 从本地 Git 配置推断显示名称，找不到时使用目录名。 */
export declare function repositoryName(repo: string): string
/** 从指定快照抽取某段源文件。 */
export declare function extractSource(
  repo: string,
  sha: string,
  source: Source,
): Source & { code: string; end: number }
