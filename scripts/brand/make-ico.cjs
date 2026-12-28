// 把一张 PNG（通常 48×48）包进 ICO 容器，做成浏览器老版本用的 favicon.ico。
// ICO 允许直接内嵌 PNG 数据（Vista 起的系统都支持）：6 字节文件头 + 16 字节目录项 + PNG 数据本身。
// 用法（在项目根目录）：node scripts/brand/make-ico.cjs <png 路径> [输出的 ico 路径，默认 public/favicon.ico]
const fs = require('fs')
const path = require('path')

const src = process.argv[2]
if (!src) {
  console.error('用法：node scripts/brand/make-ico.cjs <png 路径> [输出的 ico 路径]')
  process.exit(1)
}
const dst = process.argv[3] || path.join('public', 'favicon.ico')
const png = fs.readFileSync(src)

// PNG 的 IHDR 块在第 16～23 字节：宽、高各 4 字节（大端）
const width = png.readUInt32BE(16)
const height = png.readUInt32BE(20)
if (width > 256 || height > 256 || width !== height) {
  console.error(`图标必须是正方形且不超过 256 像素，这张是 ${width}×${height}`)
  process.exit(1)
}

const header = Buffer.alloc(6)
header.writeUInt16LE(0, 0) // 保留位
header.writeUInt16LE(1, 2) // 类型：图标
header.writeUInt16LE(1, 4) // 图片数量

const entry = Buffer.alloc(16)
entry.writeUInt8(width === 256 ? 0 : width, 0) // 宽（0 表示 256）
entry.writeUInt8(height === 256 ? 0 : height, 1) // 高
entry.writeUInt8(0, 2) // 颜色数
entry.writeUInt8(0, 3) // 保留位
entry.writeUInt16LE(1, 4) // 色彩平面
entry.writeUInt16LE(32, 6) // 位深
entry.writeUInt32LE(png.length, 8) // 数据长度
entry.writeUInt32LE(22, 12) // 数据偏移（6 字节头 + 16 字节目录项）

fs.writeFileSync(dst, Buffer.concat([header, entry, png]))
console.log(`已生成 ${dst}（${width}×${height}，${fs.statSync(dst).size} 字节）`)
