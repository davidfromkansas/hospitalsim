import { readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const entry = resolve('dist/index.html')
const output = resolve(process.argv[2] ?? 'dist/Atrium-Hospital.html')
let html = await readFile(entry, 'utf8')
const script = html.match(/<script type="module"[^>]* src="([^"]+)"[^>]*><\/script>/)
const style = html.match(/<link rel="stylesheet"[^>]* href="([^"]+)"[^>]*>/)
if (!script || !style) throw new Error('Expected a single Vite bundle and stylesheet')

const artifact = filename => readFile(resolve(dirname(entry), filename.replace(/^\//, '')))
const [js, css, assetKit] = await Promise.all([artifact(script[1]), artifact(style[1]), artifact('assets/atrium.glb')])
html = html.replace(script[0], () => `<script type="module">${js.toString().replace(/<\/script/gi, '<\\/script')}</script>`)
  .replace(style[0], () => `<style>${css}</style>`)
  .replace('</head>', () => `<meta name="atrium-asset-kit" content="data:model/gltf-binary;base64,${assetKit.toString('base64')}"></head>`)
await writeFile(output, html)
console.info(`Standalone hospital: ${output} (${Buffer.byteLength(html)} bytes)`)
