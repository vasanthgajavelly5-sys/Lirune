import { Alert, Linking } from 'react-native';
import { logger } from '@/utils/logger';

export const BUY_ME_A_COFFEE_URL = 'https://buymeacoffee.com/vasanthgajavelly';

export function isValidExternalHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export async function openExternalUrl(url: string): Promise<boolean> {
  if (!isValidExternalHttpsUrl(url)) {
    logger.warn('ExternalLinks', `Blocked unsafe external URL: ${url}`);
    return false;
  }
  try {
    // Call openURL directly: withOfflineManifest strips https from <queries>, so Android 11+ canOpenURL would return false.
    await Linking.openURL(url);
    return true;
  } catch (error) {
    logger.warn('ExternalLinks', 'Failed to open external URL', error);
    Alert.alert('Could not open link', 'Please open lirune-reader.web.app in your browser.');
    return false;
  }
}
