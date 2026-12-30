// @description App 构建的本地预览：把 .output/public 当静态站点托管（未知路径回退到 index.html，模拟 Capacitor 的 WebView 本地服务器）
// @see ../capacitor.config.ts（webDir）、../README.md「App 形态」
// 用途：在电脑浏览器里验证 App 构建——存储层自动降级为 localStorage 模拟（见 app/utils/app-storage.ts），
//       接口请求是真实的跨域请求（预览端口与网站端口不同），能验证服务端的跨域密钥中间件。
// 用法：npm run build:app && npm run preview:app -- [port]（默认 3222），
//       另开一个网站服务（如 NITRO_PORT=3112 NUXT_APP_KEY=xxx node .output/server/index.mjs），
//       在 App 的「服务器」页添加 http://127.0.0.1:3112 与同一个密钥。
// 注意：预览服务不代理 /api——App 里所有接口请求都是跨域直连，代理了反而测不到跨域路径。
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..', '.output', 'public')
const port = Number(process.argv[2] || 3222)
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
}

if (!fs.existsSync(path.join(root, 'index.html'))) {
  console.error(`[preview-app] 没找到 ${root}，先运行 npm run build:app`)
  process.exit(1)
}

http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  let file = path.join(root, pathname)
  // 目录越界一律 403；目录路径落到它的 index.html
  if (!file.startsWith(root)) { res.writeHead(403); res.end(); return }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html')
  // 不存在的路径回退到 SPA 壳（Capacitor 的 WebView 本地服务器就是这样处理前端路由的）
  if (!fs.existsSync(file)) file = path.join(root, 'index.html')
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); res.end('not found'); return }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' })
    res.end(buf)
  })
}).listen(port, '127.0.0.1', () => {
  console.log(`[preview-app] http://127.0.0.1:${port}  root=${root}`)
})
