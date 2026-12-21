import os
import subprocess
import tempfile
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.abspath(__file__))
ICO_SIZES = [(16, 16), (20, 20), (24, 24), (32, 32), (40, 40), (48, 48), (64, 64), (128, 128), (256, 256)]


def rasterize_svg(svg_path: str, size: int = 1024) -> Image.Image:
    electron_exe = os.path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe')
    renderer_js = os.path.join(ROOT, 'scripts', 'render-svg-png.mjs')
    if not os.path.exists(electron_exe):
        raise FileNotFoundError(f'Electron binary missing at {electron_exe}')
    env = os.environ.copy()
    env.pop('ELECTRON_RUN_AS_NODE', None)
    with tempfile.NamedTemporaryFile(suffix='.png', delete=False) as tmp:
        out_png = tmp.name
    try:
        subprocess.run(
            [electron_exe, renderer_js, svg_path, out_png, str(size)],
            env=env,
            check=True,
        )
        return Image.open(out_png).convert('RGBA')
    finally:
        if os.path.exists(out_png):
            os.remove(out_png)


def decontaminate_alpha(img: Image.Image, iterations: int = 12) -> Image.Image:
    """Propagate adjacent opaque edge RGB into alpha==0 pixels so scaling never blends against black (0,0,0)."""
    arr = np.array(img.convert('RGBA'), dtype=np.uint8)
    rgb = arr[..., :3].astype(np.float32)
    alpha = arr[..., 3]
    known = alpha > 8

    for _ in range(iterations):
        if np.all(known):
            break
        acc = np.zeros_like(rgb)
        cnt = np.zeros(alpha.shape, dtype=np.float32)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            sy0, sy1 = max(0, -dy), alpha.shape[0] - max(0, dy)
            sx0, sx1 = max(0, -dx), alpha.shape[1] - max(0, dx)
            ty0, ty1 = max(0, dy), alpha.shape[0] - max(0, -dy)
            tx0, tx1 = max(0, dx), alpha.shape[1] - max(0, -dx)
            km = known[sy0:sy1, sx0:sx1].astype(np.float32)
            acc[ty0:ty1, tx0:tx1] += rgb[sy0:sy1, sx0:sx1] * km[..., None]
            cnt[ty0:ty1, tx0:tx1] += km
        fill = (~known) & (cnt > 0)
        if not np.any(fill):
            break
        rgb = np.where(fill[..., None], acc / np.maximum(cnt[..., None], 1.0), rgb)
        known |= fill

    out = arr.copy()
    bleed = alpha == 0
    out[bleed, :3] = np.clip(np.round(rgb[bleed]), 0, 255).astype(np.uint8)
    return Image.fromarray(out, mode='RGBA')


def premultiplied_resize(master_premul: Image.Image, target_size: tuple[int, int]) -> Image.Image:
    """Resize an already-decontaminated RGBA master using premultiplied alpha + LANCZOS."""
    arr = np.array(master_premul, dtype=np.float32)
    a = arr[..., 3:4] / 255.0
    premul = np.concatenate([arr[..., :3] * a, arr[..., 3:4]], axis=-1)
    chans = [
        np.array(Image.fromarray(premul[..., c], mode='F').resize(target_size, Image.Resampling.LANCZOS), dtype=np.float32)
        for c in range(4)
    ]
    out_pre = np.stack(chans, axis=-1)
    out_a = np.clip(out_pre[..., 3:4], 0.0, 255.0)
    nz = out_a[..., 0] > 0.5
    out_rgb = np.zeros((*out_a.shape[:2], 3), dtype=np.float32)
    out_rgb[nz] = np.clip(out_pre[nz, :3] / (out_a[nz] / 255.0), 0.0, 255.0)
    res = Image.fromarray(np.clip(np.round(np.concatenate([out_rgb, out_a], axis=-1)), 0, 255).astype(np.uint8), mode='RGBA')
    return decontaminate_alpha(res, 16)


def save_ico(master: Image.Image, ico_path: str) -> None:
    import io
    import struct

    entries = []
    for s in ICO_SIZES:
        frame = premultiplied_resize(master, s)
        buf = io.BytesIO()
        frame.save(buf, format='ICO', sizes=[s])
        raw = buf.getvalue()
        dir_entry = raw[6:22]
        img_offset = struct.unpack_from('<I', dir_entry, 12)[0]
        img_size = struct.unpack_from('<I', dir_entry, 8)[0]
        entries.append((dir_entry[:12], raw[img_offset:img_offset + img_size]))

    offset = 6 + 16 * len(entries)
    out = bytearray(struct.pack('<HHH', 0, 1, len(entries)))
    blobs = bytearray()
    for header12, payload in entries:
        out.extend(header12)
        out.extend(struct.pack('<I', offset))
        blobs.extend(payload)
        offset += len(payload)
    out.extend(blobs)
    with open(ico_path, 'wb') as f:
        f.write(out)


def create_icons() -> None:
    os.makedirs(os.path.join(ROOT, 'assets'), exist_ok=True)
    appx_dir = os.path.join(ROOT, 'build', 'appx')
    os.makedirs(appx_dir, exist_ok=True)

    app_svg = os.path.join(ROOT, 'assets', 'branding', 'app-icon.svg')
    file_svg = os.path.join(ROOT, 'assets', 'branding', 'file-icon.svg')

    app_master = decontaminate_alpha(rasterize_svg(app_svg, 1024), 48)
    file_master = decontaminate_alpha(rasterize_svg(file_svg, 1024), 48)

    premultiplied_resize(app_master, (512, 512)).save(os.path.join(ROOT, 'assets', 'icon.png'), 'PNG')
    save_ico(app_master, os.path.join(ROOT, 'assets', 'icon.ico'))

    premultiplied_resize(file_master, (512, 512)).save(os.path.join(ROOT, 'assets', 'file-icon.png'), 'PNG')
    save_ico(file_master, os.path.join(ROOT, 'assets', 'file-icon.ico'))

    store_2160 = decontaminate_alpha(rasterize_svg(app_svg, 2160), 10)
    store_2160.save(os.path.join(ROOT, 'assets', 'StoreLogo_2160x2160.png'), 'PNG')
    premultiplied_resize(store_2160, (1080, 1080)).save(os.path.join(ROOT, 'assets', 'StoreLogo_1080x1080.png'), 'PNG')

    premultiplied_resize(app_master, (44, 44)).save(os.path.join(appx_dir, 'Square44x44Logo.png'), 'PNG')
    premultiplied_resize(app_master, (50, 50)).save(os.path.join(appx_dir, 'StoreLogo.png'), 'PNG')
    premultiplied_resize(app_master, (150, 150)).save(os.path.join(appx_dir, 'Square150x150Logo.png'), 'PNG')

    wide = Image.new('RGBA', (310, 150), (230, 243, 247, 255))
    draw = ImageDraw.Draw(wide)
    for y in range(150):
        t = y / 149.0
        r = int(242 * (1 - t) + 197 * t)
        g = int(249 * (1 - t) + 224 * t)
        b = int(251 * (1 - t) + 233 * t)
        draw.line([(0, y), (309, y)], fill=(r, g, b, 255))
    tile_icon = premultiplied_resize(app_master, (112, 112))
    wide.alpha_composite(tile_icon, ((310 - 112) // 2, (150 - 112) // 2))
    wide.save(os.path.join(appx_dir, 'Wide310x150Logo.png'), 'PNG')

    print('Generated all desktop, file-association, Store, and APPX icons from assets/branding/*.svg')


if __name__ == '__main__':
    create_icons()
