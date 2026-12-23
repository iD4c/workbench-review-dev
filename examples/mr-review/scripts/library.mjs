import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { assemble, root } from './build.mjs'
/** 只编译 src 公共入口。业务数据、私有截图和业务扩展不进入发布包。 */
async function bundle() {
  await build({
    absWorkingDir: root,
    bundle: true,
    entryPoints: ['src/index.ts', 'src/style.css'],
    outdir: 'lib',
    format: 'esm',
    external: ['react', 'react/*', 'react-dom', 'react-dom/*', 'lucide-react'],
    target: 'es2022',
    charset: 'utf8',
  })
  execFileSync(process.execPath, [path.join(root, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.lib.json'], {
    cwd: root,
    stdio: 'inherit',
  })
  await assemble({ plain: true, out: path.join(root, 'lib/standalone.html') })
  console.log('组件库已生成到 lib/')
}
await bundle()
