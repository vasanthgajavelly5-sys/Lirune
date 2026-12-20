import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDirectoryLocation } from '../services/storage/folderDisplay.ts';

test('parseDirectoryLocation extracts full subfolder path from encoded SAF tree URIs without raw content:// links', () => {
  const uri = 'content://com.android.externalstorage.documents/tree/primary%3ADownload%2FMyBooks';
  const parsed = parseDirectoryLocation(uri);

  assert.equal(parsed.label, 'MyBooks');
  assert.equal(parsed.subtitle, 'Internal Storage / Download / MyBooks');
  assert.ok(!parsed.subtitle.includes('content://'));
});

test('parseDirectoryLocation repairs previously truncated Download label on saved subfolder rows', () => {
  const uri = 'content://com.android.externalstorage.documents/tree/primary%3ADownload%2FSciFi/document/primary%3ADownload%2FSciFi';
  const parsed = parseDirectoryLocation(uri, 'Download');

  assert.equal(parsed.label, 'SciFi');
  assert.equal(parsed.subtitle, 'Internal Storage / Download / SciFi');
});

test('parseDirectoryLocation preserves pinned subfolder labels and formats local file paths cleanly', () => {
  const safPinned = parseDirectoryLocation(
    'content://com.android.externalstorage.documents/tree/primary%3ABooks',
    'Favorites Folder'
  );
  assert.equal(safPinned.label, 'Favorites Folder');
  assert.equal(safPinned.subtitle, 'Internal Storage / Books');

  const localPath = parseDirectoryLocation('/storage/emulated/0/Download/Comics');
  assert.equal(localPath.label, 'Comics');
  assert.equal(localPath.subtitle, 'Internal Storage / Download / Comics');
});
