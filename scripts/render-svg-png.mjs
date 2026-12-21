/**
 * Rasterizes an SVG file at crisp Chromium resolution with transparent background
 * using an HTMLCanvasElement inside an Electron renderer process.
 * Usage: electron scripts/render-svg-png.mjs <input.svg> <output.png> [size=2048]
 */
import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';

const [svgArg, outArg, sizeArg] = process.argv.slice(2);
if (!svgArg || !outArg) {
  console.error('Usage: electron scripts/render-svg-png.mjs <input.svg> <output.png> [size]');
  process.exit(1);
}
const size = Math.max(64, Number.parseInt(sizeArg || '2048', 10) || 2048);
const svgPath = path.resolve(svgArg);
const outPath = path.resolve(outArg);
const svgB64 = fs.readFileSync(svgPath).toString('base64');

app.disableHardwareAcceleration();

app.whenReady().then(async () => {
  const win = new BrowserWindow({
    width: 64,
    height: 64,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  await win.loadURL('data:text/html,<!DOCTYPE html><html><body></body></html>');
  const dataUrl = await win.webContents.executeJavaScript(`
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = ${size};
        c.height = ${size};
        const ctx = c.getContext('2d');
        ctx.clearRect(0, 0, ${size}, ${size});
        ctx.drawImage(img, 0, 0, ${size}, ${size});
        resolve(c.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('SVG load failed'));
      img.src = 'data:image/svg+xml;base64,${svgB64}';
    })
  `);

  const pngBuf = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, pngBuf);
  win.destroy();
  app.quit();
}).catch((err) => {
  console.error(err);
  process.exit(1);
});
