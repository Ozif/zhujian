// @description 竹简学习台桌面版的程序入口（Tauri 壳）。
//   窗口、图标、安装包等都在 tauri.conf.json 里配置；这里只挂两个插件：
//   - tauri_plugin_fs：题库正文与图片写进 App 数据目录（%APPDATA%\codes.ozif.quiz.desktop），
//     对应手机版 Capacitor 的 Directory.Data，见 ../app/utils/app-storage.ts 的 Tauri 分支
//   - tauri_plugin_opener：GitHub 等外链交给系统默认浏览器打开，见 ../app/plugins/app-init.client.ts
//   前端能调用哪些插件命令由 ./capabilities/default.json 限制（只放行 App 数据目录的读写与 http / https 外链）。
//   页面本身不需要 Rust 命令：所有业务逻辑都在前端，与手机版共用同一份 App 构建产物。
// @see ./tauri.conf.json、./capabilities/default.json、../app/utils/app-storage.ts

// 发行版不弹控制台窗口（调试版保留，方便看 panic 信息）
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .run(tauri::generate_context!())
        .expect("Tauri 启动失败");
}
