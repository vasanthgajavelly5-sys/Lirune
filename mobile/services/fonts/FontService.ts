/**
 * Lirune Reader Mobile — Custom Font Management Service ("My Fonts")
 * Imports local .ttf and .otf font files, persists them in app storage,
 * and makes them available for reflowable reader styling.
 */

import * as FileSystem from 'expo-file-system/legacy';
import * as DocumentPicker from 'expo-document-picker';
import { getDatabase } from '@/services/database/Database';
import { registerCustomFontCss, removeCustomFontCss, clearCustomFontCss } from '@/services/fonts/customFontCss';
import { logger } from '@/utils/logger';

const TAG = 'FontService';
const FONTS_DIR = `${FileSystem.documentDirectory || ''}fonts/`;
const MAX_READER_FONT_BYTES = 20 * 1024 * 1024;

export interface CustomFont {
  id: string;
  name: string;
  fontUri: string;
  dateAdded: number;
}

export class FontService {
  private static instance: FontService;
  private fonts: CustomFont[] = [];
  private initialized = false;

  private constructor() {}

  static getInstance(): FontService {
    if (!FontService.instance) {
      FontService.instance = new FontService();
    }
    return FontService.instance;
  }

  async ensureDirectory(): Promise<void> {
    try {
      const info = await FileSystem.getInfoAsync(FONTS_DIR);
      if (!info.exists) {
        await FileSystem.makeDirectoryAsync(FONTS_DIR, { intermediates: true });
      }
    } catch (err) {
      logger.error(TAG, 'Error ensuring fonts directory', err);
    }
  }

  /**
   * Loads all custom fonts from the local SQLite database.
   */
  async getCustomFonts(): Promise<CustomFont[]> {
    if (this.initialized) return this.fonts;

    await this.ensureDirectory();
    const db = await getDatabase();
    if (!db) return [];

    try {
      const rows = await db.getAllAsync<{
        id: string;
        name: string;
        fontUri: string;
        dateAdded: number;
      }>('SELECT * FROM custom_fonts ORDER BY dateAdded DESC');

      this.fonts = rows.map((r) => ({
        id: r.id,
        name: r.name,
        fontUri: r.fontUri,
        dateAdded: r.dateAdded,
      }));
      this.initialized = true;
      return this.fonts;
    } catch (err) {
      logger.error(TAG, 'Error querying custom fonts', err);
      return [];
    }
  }

  async prepareFontForReader(idOrFamily: string): Promise<boolean> {
    const id = idOrFamily.startsWith('custom-font:') ? idOrFamily.slice('custom-font:'.length) : idOrFamily;
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) return false;
    const font = (await this.getCustomFonts()).find((item) => item.id === id);
    if (!font) return false;
    const info = await FileSystem.getInfoAsync(font.fontUri);
    if (!info.exists || !info.size || info.size > MAX_READER_FONT_BYTES) {
      throw new Error('Custom fonts must be available locally and no larger than 20 MB.');
    }
    const base64 = await FileSystem.readAsStringAsync(font.fontUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const extension = font.fontUri.toLowerCase().endsWith('.otf') ? '.otf' : '.ttf';
    registerCustomFontCss(`LiruneCustom_${font.id}`, extension, base64);
    return true;
  }

  /**
   * Prompts user to pick a .ttf or .otf file and copies it to local fonts storage.
   */
  async importFont(): Promise<CustomFont | null> {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['font/ttf', 'font/otf', 'application/x-font-ttf', 'application/x-font-opentype', '*/*'],
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) {
        return null;
      }

      const asset = result.assets[0];
      const lowerName = asset.name.toLowerCase();
      if (!lowerName.endsWith('.ttf') && !lowerName.endsWith('.otf')) {
        throw new Error('Please select a valid .ttf or .otf font file.');
      }
      if (typeof asset.size === 'number' && asset.size > MAX_READER_FONT_BYTES) {
        throw new Error('Custom fonts must be no larger than 20 MB.');
      }

      await this.ensureDirectory();

      const cleanName = asset.name.replace(/\.[^/.]+$/, '').trim();
      const ext = lowerName.endsWith('.otf') ? '.otf' : '.ttf';
      const fontId = `font_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const destPath = `${FONTS_DIR}${fontId}${ext}`;

      await FileSystem.copyAsync({
        from: asset.uri,
        to: destPath,
      });
      return await this.finalizeImportedFont(fontId, cleanName, destPath);
    } catch (err) {
      logger.error(TAG, 'Failed importing custom font', err);
      throw err;
    }
  }

  /**
   * Restores a local font file from base64 bytes (e.g. from a portable ZIP backup).
   */
  async importFontFromBase64(id: string, name: string, extension: string, base64: string): Promise<CustomFont> {
    const safeExt = extension.toLowerCase().endsWith('otf') ? '.otf' : '.ttf';
    const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || `font_${Date.now()}`;
    await this.ensureDirectory();
    const destPath = `${FONTS_DIR}${safeId}${safeExt}`;
    await FileSystem.writeAsStringAsync(destPath, base64, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return this.finalizeImportedFont(safeId, (name || 'Imported font').slice(0, 60), destPath);
  }

  private async finalizeImportedFont(fontId: string, cleanName: string, destPath: string): Promise<CustomFont> {
    const copied = await FileSystem.getInfoAsync(destPath);
    if (!copied.exists || !copied.size || copied.size > MAX_READER_FONT_BYTES) {
      await FileSystem.deleteAsync(destPath, { idempotent: true });
      throw new Error('Custom fonts must be available locally and no larger than 20 MB.');
    }

    const customFont: CustomFont = {
      id: fontId,
      name: cleanName,
      fontUri: destPath,
      dateAdded: Date.now(),
    };

    const db = await getDatabase();
    if (db) {
      await db.runAsync(
        'INSERT OR REPLACE INTO custom_fonts (id, name, fontUri, dateAdded) VALUES (?, ?, ?, ?)',
        [customFont.id, customFont.name, customFont.fontUri, customFont.dateAdded]
      );
    }

    this.fonts = [customFont, ...this.fonts.filter((item) => item.id !== fontId)];
    logger.info(TAG, `Successfully imported font "${cleanName}"`);
    return customFont;
  }

  /**
   * Removes a custom font and deletes its file.
   */
  async removeFont(id: string): Promise<void> {
    const font = this.fonts.find((f) => f.id === id);
    if (!font) return;

    try {
      const info = await FileSystem.getInfoAsync(font.fontUri);
      if (info.exists) {
        await FileSystem.deleteAsync(font.fontUri, { idempotent: true });
      }

      const db = await getDatabase();
      if (db) {
        await db.runAsync('DELETE FROM custom_fonts WHERE id = ?', [id]);
      }

      this.fonts = this.fonts.filter((f) => f.id !== id);
      removeCustomFontCss(`LiruneCustom_${id}`);
    } catch (err) {
      logger.error(TAG, `Error removing font ${id}`, err);
    }
  }

  resetCache(): void {
    this.fonts = [];
    this.initialized = false;
    clearCustomFontCss();
  }
}

export const fontService = FontService.getInstance();
