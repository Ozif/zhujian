# @description 生成 App 的全套 Android 启动器图标与启动画面：纸色底 + 朱红方印 + 白色楷体「竹」
# 风格沿用 uni-app 版的图标（那一版是「简」字印，颜色与比例都是从它的 192x192 图上量出来的），
# 2026-12-30 用户要求换成「竹」字、其余保持差不多。
# 用法（在仓库根目录执行。Python 只经 uv 运行，Pillow 临时装进 uv 的缓存，不碰全局环境）：
#   uv run --no-project --with pillow python scripts/make-app-icons.py
#   只生成桌面版（Tauri）的图标源图 src-tauri/app-icon.png、不动 Android 资源：
#   uv run --no-project --with pillow python scripts/make-app-icons.py --desktop-only
# 改字、改颜色只动下面「参数」一节，重跑一遍就会覆盖 android/app/src/main/res 下的全部图标与启动画面。
# @see ../android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml（自适应图标怎样拼前景层与背景色）
#      ../README.md（App 形态说明）、../src-tauri/（桌面版；app-icon.png 再经 `npx tauri icon` 生成全套 ico / png）

import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

# ==================== 参数 ====================

# 印章上的字与字体。华文楷体与 uni-app 版图标是同一款字体（Windows 自带，路径只在这台机器上有效）
CHARACTER = '竹'
FONT_PATH = r'C:\Windows\Fonts\STKAITI.TTF'
# 字的墨迹宽度占印章边长的比例（「竹」是左右结构、字形偏宽，所以按宽度定大小）
GLYPH_WIDTH_RATIO = 0.70

# 颜色取自 uni-app 版的图标：纸色从上到下略微变深，印章朱红从上到下略微变暗，字是纸白
PAPER_TOP = (247, 241, 230)
PAPER_BOTTOM = (239, 229, 209)
SEAL_TOP = (192, 58, 45)
SEAL_BOTTOM = (150, 40, 32)
SEAL_EDGE = (118, 31, 25)
GLYPH = (245, 238, 225)

# 印章圆角占边长的比例。自适应图标的前景层要用更大的圆角，才能在圆形遮罩下四角不被裁
SEAL_RADIUS = 0.22
SEAL_RADIUS_ADAPTIVE = 0.24

# 传统图标（Android 7 及以下）与圆形图标里印章占整图的比例
SEAL_RATIO_LEGACY = 0.72
SEAL_RATIO_ROUND = 0.60
# 自适应图标：画布 108dp，系统只保留中间 72dp 的可见区（圆形遮罩的直径）。
# 印章边长取 52dp：占可见区的 72%，与传统图标、uni-app 版的比例一样，四角也落在可见圆内不会被裁
ADAPTIVE_CANVAS_DP = 108
ADAPTIVE_SEAL_DP = 52
LEGACY_ICON_DP = 48

# 启动画面里印章的边长占画面短边的比例
SPLASH_SEAL_RATIO = 0.30
# 桌面版（Windows exe）图标源图的边长：`npx tauri icon` 从这一张图缩出全套尺寸，所以要给足够大的
DESKTOP_ICON_PX = 1024

# 先按这个倍数画，再缩小到目标尺寸：圆角和笔画边缘才平滑
SS = 4

# 各密度对应的像素倍数（mdpi = 1 倍）
DENSITIES = {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}
# 启动画面的像素尺寸（横屏与竖屏，宽 高），与 Capacitor 生成的默认文件保持一致
SPLASH_SIZES = {
    'mdpi': (480, 320, 320, 480),
    'hdpi': (800, 480, 480, 800),
    'xhdpi': (1280, 720, 720, 1280),
    'xxhdpi': (1600, 960, 960, 1600),
    'xxxhdpi': (1920, 1280, 1280, 1920),
}

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android' / 'app' / 'src' / 'main' / 'res'


# ==================== 绘制 ====================

def vertical_gradient(size, top, bottom):
    """从上到下的渐变方块。size 是边长（放大后的像素数）"""
    column = Image.new('RGB', (1, size))
    for y in range(size):
        t = y / (size - 1)
        column.putpixel((0, y), tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)))
    return column.resize((size, size)).convert('RGBA')


def draw_paper(size):
    """纸色背景：铺满整个画布的竖向渐变"""
    return vertical_gradient(size, PAPER_TOP, PAPER_BOTTOM)


def draw_seal(size, radius_ratio):
    """朱红方印：圆角矩形，从上到下略微变暗，最外圈再描一道更深的边（模拟印章边缘积墨）"""
    fill = vertical_gradient(size, SEAL_TOP, SEAL_BOTTOM)
    radius = round(size * radius_ratio)
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    seal = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    seal.paste(fill, (0, 0), mask)
    edge = max(1, round(size * 0.012))
    box = (edge // 2, edge // 2, size - 1 - edge // 2, size - 1 - edge // 2)
    ImageDraw.Draw(seal).rounded_rectangle(box, radius=radius, outline=SEAL_EDGE + (255,), width=edge)
    return seal


def draw_glyph(size):
    """白色「竹」字：按墨迹范围居中，宽度按 GLYPH_WIDTH_RATIO 定"""
    # 先用一个基准字号量出字的墨迹宽度，再按目标宽度反推出真正的字号
    base_size = 200
    font = ImageFont.truetype(FONT_PATH, base_size)
    box = font.getbbox(CHARACTER)
    ink_width = box[2] - box[0]
    font_size = max(1, round(base_size * (size * GLYPH_WIDTH_RATIO) / ink_width))
    font = ImageFont.truetype(FONT_PATH, font_size)
    box = font.getbbox(CHARACTER)
    ink_width = box[2] - box[0]
    ink_height = box[3] - box[1]
    # 字画在一层灰度遮罩上，再把遮罩当成透明度贴成纸白色
    mask = Image.new('L', (size, size), 0)
    x = (size - ink_width) / 2 - box[0]
    y = (size - ink_height) / 2 - box[1]
    ImageDraw.Draw(mask).text((x, y), CHARACTER, font=font, fill=255)
    glyph = Image.new('RGBA', (size, size), GLYPH + (255,))
    glyph.putalpha(mask)
    return glyph


def draw_seal_with_glyph(size, radius_ratio):
    """带字的印章（透明背景），size 是印章边长"""
    seal = draw_seal(size, radius_ratio)
    seal.alpha_composite(draw_glyph(size))
    return seal


def make_icon(target_px, seal_ratio, shape, radius_ratio=SEAL_RADIUS):
    """生成一张正方形图。
    target_px：目标边长；seal_ratio：印章占整图的比例；
    shape：'square' 铺满的纸底 / 'circle' 圆形纸底 / 'none' 透明底（自适应图标的前景层）"""
    size = target_px * SS
    canvas = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    if shape != 'none':
        paper = draw_paper(size)
        if shape == 'circle':
            mask = Image.new('L', (size, size), 0)
            ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
            canvas.paste(paper, (0, 0), mask)
        else:
            canvas.paste(paper, (0, 0))
    seal_size = round(size * seal_ratio)
    seal = draw_seal_with_glyph(seal_size, radius_ratio)
    offset = (size - seal_size) // 2
    canvas.alpha_composite(seal, (offset, offset))
    return canvas.resize((target_px, target_px), Image.LANCZOS)


def make_splash(width_px, height_px):
    """启动画面：纸色渐变铺满，印章居中"""
    width, height = width_px * SS, height_px * SS
    canvas = draw_paper(height).resize((width, height))
    seal_size = round(min(width, height) * SPLASH_SEAL_RATIO)
    seal = draw_seal_with_glyph(seal_size, SEAL_RADIUS)
    canvas.alpha_composite(seal, ((width - seal_size) // 2, (height - seal_size) // 2))
    return canvas.resize((width_px, height_px), Image.LANCZOS)


def save(image, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, optimize=True)
    print(f'  {path.relative_to(ROOT)}  {image.size[0]}x{image.size[1]}')


def write_background_color():
    """自适应图标的背景只能是纯色：取纸色渐变的中间色。前景层的透明部分就露出这个颜色"""
    middle = tuple(round((a + b) / 2) for a, b in zip(PAPER_TOP, PAPER_BOTTOM))
    hex_color = '#%02X%02X%02X' % middle
    content = (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<resources>\n'
        f'    <color name="ic_launcher_background">{hex_color}</color>\n'
        '</resources>\n'
    )
    path = RES / 'values' / 'ic_launcher_background.xml'
    # 仓库里的文本文件统一 CRLF
    with open(path, 'w', encoding='utf-8', newline='\r\n') as f:
        f.write(content)
    print(f'  {path.relative_to(ROOT)}  {hex_color}')


def main():
    # --desktop-only：只画桌面版的图标源图（纸底方印，与传统图标同一布局），不碰 Android 那一套
    if '--desktop-only' in sys.argv:
        print('生成桌面版图标源图：')
        save(make_icon(DESKTOP_ICON_PX, SEAL_RATIO_LEGACY, 'square'), ROOT / 'src-tauri' / 'app-icon.png')
        return

    print('生成启动器图标：')
    for name, density in DENSITIES.items():
        folder = RES / f'mipmap-{name}'
        legacy_px = round(LEGACY_ICON_DP * density)
        adaptive_px = round(ADAPTIVE_CANVAS_DP * density)
        # 传统图标：uni-app 版的原样布局
        save(make_icon(legacy_px, SEAL_RATIO_LEGACY, 'square'), folder / 'ic_launcher.png')
        # 圆形图标：印章缩小一点，四角落在圆内
        save(make_icon(legacy_px, SEAL_RATIO_ROUND, 'circle'), folder / 'ic_launcher_round.png')
        # 自适应图标的前景层：透明底，系统按自己的遮罩（圆形 / 圆角方形）裁
        save(make_icon(adaptive_px, ADAPTIVE_SEAL_DP / ADAPTIVE_CANVAS_DP, 'none', SEAL_RADIUS_ADAPTIVE), folder / 'ic_launcher_foreground.png')

    print('生成启动画面：')
    for name, (land_w, land_h, port_w, port_h) in SPLASH_SIZES.items():
        save(make_splash(land_w, land_h), RES / f'drawable-land-{name}' / 'splash.png')
        save(make_splash(port_w, port_h), RES / f'drawable-port-{name}' / 'splash.png')
    # 不分横竖屏的默认资源（Capacitor 生成的默认文件是横屏尺寸）
    land_w, land_h = SPLASH_SIZES['mdpi'][:2]
    save(make_splash(land_w, land_h), RES / 'drawable' / 'splash.png')

    print('自适应图标背景色：')
    write_background_color()


if __name__ == '__main__':
    main()
