// @description Tauri 的构建脚本：把 tauri.conf.json 里 frontendDist 指向的静态产物打进可执行文件，并生成图标 / 清单等资源。
//   固定写法，不用改
// @see ./Cargo.toml、./tauri.conf.json

fn main() {
    tauri_build::build()
}
