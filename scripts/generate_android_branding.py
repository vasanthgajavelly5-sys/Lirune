import os
import sys
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from generate_icon import decontaminate_alpha, premultiplied_resize, rasterize_svg  # noqa: E402


def make_mist_background(size: int) -> Image.Image:
    """Create the canonical soft-mist vertical gradient (#F2F9FB -> #C5E0E9)."""
    bg = Image.new('RGBA', (size, size), (230, 243, 247, 255))
    draw = ImageDraw.Draw(bg)
    for y in range(size):
        t = y / max(1, size - 1)
        r = int(round(242 * (1 - t) + 197 * t))
        g = int(round(249 * (1 - t) + 224 * t))
        b = int(round(251 * (1 - t) + 233 * t))
        draw.line([(0, y), (size - 1, y)], fill=(r, g, b, 255))
    return bg


def main() -> None:
    app_svg = os.path.join(ROOT, 'assets', 'branding', 'app-icon.svg')
    fg_svg = os.path.join(ROOT, 'assets', 'branding', 'app-foreground.svg')

    app_master = decontaminate_alpha(rasterize_svg(app_svg, 1024), 18)
    fg_master = decontaminate_alpha(rasterize_svg(fg_svg, 1024), 18)

    mobile_assets = os.path.join(ROOT, 'mobile', 'assets')
    os.makedirs(mobile_assets, exist_ok=True)

    # 1. Full-bleed square app store / expo icon (1024x1024, mist backdrop + foreground)
    icon_1024 = make_mist_background(1024)
    fg_for_square = premultiplied_resize(fg_master, (1024, 1024))
    icon_1024.alpha_composite(fg_for_square, (0, 0))
    icon_1024.save(os.path.join(mobile_assets, 'icon.png'), 'PNG')

    # 2. Adaptive foreground (1024x1024) from app-foreground.svg (already sized for 66% safe zone)
    fg_1024 = premultiplied_resize(fg_master, (1024, 1024))
    fg_1024.save(os.path.join(mobile_assets, 'android-icon-foreground.png'), 'PNG')

    # 3. Adaptive background (1024x1024) light mist gradient (#F2F9FB -> #C5E0E9)
    bg_1024 = make_mist_background(1024)
    bg_1024.save(os.path.join(mobile_assets, 'android-icon-background.png'), 'PNG')

    # 4. Monochrome themed icon (Android 13+)
    mono_1024 = Image.new('RGBA', (1024, 1024), (0, 0, 0, 0))
    alpha = fg_1024.split()[3]
    white = Image.new('RGBA', (1024, 1024), (255, 255, 255, 255))
    mono_1024.paste(white, (0, 0), alpha)
    mono_1024.save(os.path.join(mobile_assets, 'android-icon-monochrome.png'), 'PNG')

    # 5. Splash icon & web favicon
    premultiplied_resize(app_master, (1024, 1024)).save(os.path.join(mobile_assets, 'splash-icon.png'), 'PNG')
    premultiplied_resize(app_master, (48, 48)).save(os.path.join(mobile_assets, 'favicon.png'), 'PNG')

    # 6. Native Android mipmaps & drawables if mobile/android/app/src/main/res exists
    res_dir = os.path.join(ROOT, 'mobile', 'android', 'app', 'src', 'main', 'res')
    densities = {
        'mdpi': {'icon': 48, 'fg': 108, 'splash': 96},
        'hdpi': {'icon': 72, 'fg': 162, 'splash': 144},
        'xhdpi': {'icon': 96, 'fg': 216, 'splash': 192},
        'xxhdpi': {'icon': 144, 'fg': 324, 'splash': 288},
        'xxxhdpi': {'icon': 192, 'fg': 432, 'splash': 384},
    }
    if os.path.isdir(res_dir):
        for density, sizes in densities.items():
            mipmap_folder = os.path.join(res_dir, f'mipmap-{density}')
            os.makedirs(mipmap_folder, exist_ok=True)
            icon_dim = sizes['icon']
            d_icon = premultiplied_resize(app_master, (icon_dim, icon_dim))
            d_icon.save(os.path.join(mipmap_folder, 'ic_launcher.webp'), 'WEBP', quality=95)
            d_icon.save(os.path.join(mipmap_folder, 'ic_launcher_round.webp'), 'WEBP', quality=95)

            fg_dim = sizes['fg']
            d_fg = premultiplied_resize(fg_master, (fg_dim, fg_dim))
            d_fg.save(os.path.join(mipmap_folder, 'ic_launcher_foreground.webp'), 'WEBP', quality=95)

            d_bg = make_mist_background(fg_dim)
            d_bg.save(os.path.join(mipmap_folder, 'ic_launcher_background.webp'), 'WEBP', quality=95)

            d_mono = Image.new('RGBA', (fg_dim, fg_dim), (0, 0, 0, 0))
            d_white = Image.new('RGBA', (fg_dim, fg_dim), (255, 255, 255, 255))
            d_mono.paste(d_white, (0, 0), d_fg.split()[3])
            d_mono.save(os.path.join(mipmap_folder, 'ic_launcher_monochrome.webp'), 'WEBP', quality=95)

            drawable_folder = os.path.join(res_dir, f'drawable-{density}')
            os.makedirs(drawable_folder, exist_ok=True)
            splash_dim = sizes['splash']
            premultiplied_resize(app_master, (splash_dim, splash_dim)).save(
                os.path.join(drawable_folder, 'splashscreen_logo.png'), 'PNG'
            )

    print('Successfully generated all Android branding assets from assets/branding/*.svg')


if __name__ == '__main__':
    main()
