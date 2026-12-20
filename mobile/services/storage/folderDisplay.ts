/**
 * Parses Android SAF tree/document URIs and local file paths into clean
 * human-readable subfolder titles and breadcrumbs, never exposing raw content:// URIs.
 */

export interface DirectoryDisplayInfo {
  label: string;
  subtitle: string;
  segments: string[];
}

function formatVolumeName(volumeId: string): string {
  const lower = volumeId.toLowerCase();
  if (lower === 'primary') return 'Internal Storage';
  if (lower === 'home') return 'Documents';
  if (lower === 'downloads' || lower.startsWith('msd')) return 'Downloads';
  return volumeId ? `Storage (${volumeId})` : 'Device Storage';
}

export function parseDirectoryLocation(uri: string, storedLabel?: string): DirectoryDisplayInfo {
  const raw = String(uri || '').trim();
  const cleanStored = String(storedLabel || '').trim();

  try {
    const decoded = decodeURIComponent(raw);

    if (decoded.startsWith('/') || decoded.startsWith('file://')) {
      const normalized = decoded.replace(/^file:\/\//i, '').replace(/\/+$/, '');
      const withoutPrimaryPrefix = normalized.replace(/^\/storage\/emulated\/\d+\/?/i, '');
      const segments = withoutPrimaryPrefix.split('/').filter(Boolean);
      const leaf = segments[segments.length - 1] || 'Internal Storage';
      const label =
        cleanStored &&
        cleanStored !== 'Selected Folder' &&
        cleanStored !== 'Root' &&
        !(segments.length > 1 && segments.slice(0, -1).includes(cleanStored))
          ? cleanStored
          : leaf;
      const subtitle =
        segments.length > 0 ? `Internal Storage / ${segments.join(' / ')}` : 'Internal Storage';
      return { label, subtitle, segments };
    }

    let idPart = decoded;
    if (decoded.includes('/tree/')) {
      idPart = decoded.split('/tree/')[1].split('/document/')[0];
    } else if (decoded.includes('/document/')) {
      idPart = decoded.split('/document/')[1];
    }

    const colonIdx = idPart.indexOf(':');
    if (colonIdx !== -1) {
      const volumeId = idPart.slice(0, colonIdx);
      const relPath = idPart.slice(colonIdx + 1);
      const segments = relPath.split('/').filter(Boolean);
      const volumeName = formatVolumeName(volumeId);

      if (segments.length > 0) {
        const leaf = segments[segments.length - 1];
        // Fix older saved rows where `.split('/')[0]` truncated Download/Subfolder -> "Download"
        const wasTruncatedParent =
          Boolean(cleanStored) &&
          segments.length > 1 &&
          segments.slice(0, -1).includes(cleanStored);
        const label =
          cleanStored &&
          cleanStored !== 'Selected Folder' &&
          cleanStored !== 'Root' &&
          !wasTruncatedParent
            ? cleanStored
            : leaf;
        return {
          label,
          subtitle: `${volumeName} / ${segments.join(' / ')}`,
          segments,
        };
      }

      return {
        label: cleanStored && cleanStored !== 'Selected Folder' ? cleanStored : volumeName,
        subtitle: volumeName,
        segments: [],
      };
    }
  } catch {
    // Fall through to clean generic device-folder text instead of leaking raw URIs
  }

  const safeLabel =
    cleanStored && !cleanStored.startsWith('content://') ? cleanStored : 'Selected Folder';
  return {
    label: safeLabel,
    subtitle: 'Device folder',
    segments: [],
  };
}
