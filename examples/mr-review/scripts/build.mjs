import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { documentHTML } from '../app/document.mjs'
export const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)))

/** 独立构建 HTML，生成脚本哈希以禁止记录内的任意代码执行。 */
export async function assemble({ reports = [], plain = true, out }) {
  const common = {
    bundle: true,
    minify: true,
    write: false,
    absWorkingDir: root,
    target: 'es2022',
    legalComments: 'inline',
    charset: 'utf8',
    logLevel: 'silent',
  }
  const [js, css] = await Promise.all([
    build({
      ...common,
      entryPoints: ['app/entry.tsx'],
      format: 'iife',
      define: { 'process.env.NODE_ENV': '"production"' },
      plugins: plain
        ? [
            {
              name: 'plain',
              /** 通用模板完全跳过业务组件及其依赖。 */
              setup(b) {
                b.onResolve({ filter: /^\.\.\/extensions$/ }, () => ({ path: 'plain', namespace: 'plain' }))
                b.onLoad({ filter: /.*/, namespace: 'plain' }, () => ({ contents: 'export const extensions=[]' }))
              },
            },
          ]
        : [],
    }),
    build({ ...common, entryPoints: [plain ? 'app/standalone.css' : 'app/style.css'] }),
  ])
  const licenses = ['react', 'react-dom', 'scheduler', 'lucide-react', '@dagrejs/dagre', '@dagrejs/graphlib'].map(
    (name) => [name, path.join(root, 'node_modules', name, 'LICENSE')],
  )
  if (!plain) licenses.push(['Day.js', path.join(root, 'fixtures/DAYJS-LICENSE.txt')])
  const notice = licenses
    .map(([name, file]) => name + '\n' + fs.readFileSync(file, 'utf8'))
    .join('\n\n')
    .replaceAll('*/', '* /')
  const script = ('/*!\n' + notice + '\n*/\n' + js.outputFiles[0].text).replace(/\r\n?/g, '\n')
  const styles = css.outputFiles[0].text
  if (/<\/script/i.test(script) || /<\/style/i.test(styles)) throw Error('发现不能内联的脚本或样式结束标签。')
  const hash = createHash('sha256').update(script).digest('base64')
  const policy = `default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'sha256-${hash}'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'`
  const html = documentHTML({ data: { reviews: reports }, script, styles, policy })
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, html)
  console.log(
    reports.length +
      ' 份记录  ' +
      (Buffer.byteLength(html) / 1024 / 1024).toFixed(2) +
      ' MB  ' +
      path.resolve(out),
  )
  return out
}
