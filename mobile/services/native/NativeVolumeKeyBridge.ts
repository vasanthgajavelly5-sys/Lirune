/**
 * Lirune Reader Mobile — Native Volume Key Bridge
 *
 * Connects the active reader screen to the `LiruneVolumeKeys` Android module so
 * hardware volume buttons turn pages while reading without overriding normal
 * device media volume outside the reader.
 */

import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import { logger } from '@/utils/logger';

const TAG = 'NativeVolumeKeyBridge';
const EVENT_NAME = 'liruneVolumeKey';

export interface VolumeKeyPressEvent {
  key: 'up' | 'down';
  repeatCount: number;
}

const { LiruneVolumeKeys } = NativeModules;

export const nativeVolumeKeys = {
  isAvailable(): boolean {
    return Platform.OS === 'android' && !!LiruneVolumeKeys;
  },

  async setCaptureVolumeKeys(enabled: boolean): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      return await LiruneVolumeKeys.setCaptureVolumeKeys(enabled);
    } catch (err) {
      logger.warn(TAG, 'setCaptureVolumeKeys failed', err);
      return false;
    }
  },

  subscribe(listener: (event: VolumeKeyPressEvent) => void): () => void {
    if (!this.isAvailable()) return () => {};
    const emitter = new NativeEventEmitter(LiruneVolumeKeys);
    const subscription = emitter.addListener(EVENT_NAME, (raw: unknown) => {
      if (!raw || typeof raw !== 'object') return;
      const obj = raw as { key?: unknown; repeatCount?: unknown };
      if (obj.key !== 'up' && obj.key !== 'down') return;
      const repeatCount =
        typeof obj.repeatCount === 'number' && Number.isFinite(obj.repeatCount) ? obj.repeatCount : 0;
      listener({ key: obj.key, repeatCount });
    });
    return () => {
      subscription.remove();
    };
  },
};
