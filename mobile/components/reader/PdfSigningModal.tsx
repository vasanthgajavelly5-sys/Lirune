import React, { useState, useRef, useMemo, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Image,
  PanResponder,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { WebView } from 'react-native-webview';
import { useRouter } from 'expo-router';
import { Book, createDirectOpenBook } from '@/models/Book';
import { useThemeContext } from '@/theme/ThemeContext';
import { READER_WEBVIEW_PROPS, createReaderNonce, readerScript, withReaderCsp } from '@/services/security/webviewPolicy';
import {
  base64ToUint8Array,
  uint8ArrayToBase64,
  defaultSignedName,
  hasValidImageSignature,
  embedSignatureInPdf,
} from '@/services/pdf/pdfSigning';
import { useReaderStore } from '@/state/readerStore';

interface PdfSigningModalProps {
  visible: boolean;
  book: Book;
  sourceUri: string;
  currentPage: number;
  totalPages: number;
  onClose: () => void;
}

interface SignatureAsset {
  dataUrl: string;
  bytes: Uint8Array;
  mime: 'image/png' | 'image/jpeg';
  width: number;
  height: number;
}

const MAX_PDF_SIGN_BYTES = 100 * 1024 * 1024;
const MAX_SIG_IMAGE_BYTES = 10 * 1024 * 1024;

const SIGNATURE_PAD_NONCE = createReaderNonce();

const SIGNATURE_PAD_HTML = withReaderCsp(
  `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: rgb(255,255,255); overflow: hidden; touch-action: none; }
  canvas { display: block; width: 100%; height: 100%; touch-action: none; }
</style>
</head>
<body>
<canvas id="pad"></canvas>
${readerScript(
  `
(function() {
  var canvas = document.getElementById('pad');
  var ctx = canvas.getContext('2d');
  var strokes = [];
  var active = null;
  var drawing = false;

  function resize() {
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redraw();
  }

  function redraw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = 'rgb(17, 24, 39)';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var i = 0; i < strokes.length; i++) {
      var pts = strokes[i];
      if (!pts.length) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var j = 1; j < pts.length; j++) ctx.lineTo(pts[j].x, pts[j].y);
      ctx.stroke();
    }
  }

  function getPoint(ev) {
    var rect = canvas.getBoundingClientRect();
    var p = ev.touches ? ev.touches[0] : ev;
    return { x: p.clientX - rect.left, y: p.clientY - rect.top };
  }

  function emit() {
    if (!window.ReactNativeWebView) return;
    if (!strokes.length) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'cleared' }));
      return;
    }
    var dataUrl = canvas.toDataURL('image/png');
    window.ReactNativeWebView.postMessage(JSON.stringify({
      type: 'signature',
      dataUrl: dataUrl,
      width: canvas.width,
      height: canvas.height
    }));
  }

  canvas.addEventListener('pointerdown', function(e) {
    drawing = true;
    active = [getPoint(e)];
    strokes.push(active);
    redraw();
  });
  canvas.addEventListener('pointermove', function(e) {
    if (!drawing || !active) return;
    active.push(getPoint(e));
    redraw();
  });
  function finishStroke() {
    if (!drawing) return;
    drawing = false;
    active = null;
    emit();
  }
  canvas.addEventListener('pointerup', finishStroke);
  canvas.addEventListener('pointercancel', finishStroke);

  window.__clearPad = function() { strokes = []; redraw(); emit(); };
  window.__undoPad = function() { strokes.pop(); redraw(); emit(); };
  window.addEventListener('resize', resize);
  resize();
})();`,
  SIGNATURE_PAD_NONCE
)}
</body>
</html>`,
  SIGNATURE_PAD_NONCE
);

export function PdfSigningModal({
  visible,
  book,
  sourceUri,
  currentPage,
  totalPages,
  onClose,
}: PdfSigningModalProps) {
  const { colors } = useThemeContext();
  const router = useRouter();
  const padRef = useRef<WebView>(null);

  const safeTotalPages = Math.max(1, totalPages || 1);
  const [mode, setMode] = useState<'draw' | 'image'>('draw');
  const [signature, setSignature] = useState<SignatureAsset | null>(null);
  const [targetPage, setTargetPage] = useState<number>(Math.max(1, Math.min(safeTotalPages, currentPage || 1)));
  const [sigWidth, setSigWidth] = useState<number>(180);
  const [xRatio, setXRatio] = useState<number>(0.72);
  const [yRatio, setYRatio] = useState<number>(0.82);
  const [stageLayout, setStageLayout] = useState<{ width: number; height: number }>({ width: 240, height: 320 });
  const [saving, setSaving] = useState(false);
  const [step, setStep] = useState<'edit' | 'review'>('edit');
  const [pendingSignedPdf, setPendingSignedPdf] = useState<{
    bytes: Uint8Array;
    name: string;
    size: number;
    pageNumber: number;
    pageCount: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedCopy, setSavedCopy] = useState<{ uri: string; name: string; size: number } | null>(null);

  useEffect(() => {
    if (visible) {
      setTargetPage(Math.max(1, Math.min(safeTotalPages, currentPage || 1)));
      setStep('edit');
      setPendingSignedPdf(null);
      setErrorMsg(null);
      setSavedCopy(null);
    }
  }, [visible, currentPage, safeTotalPages]);

  const dragOrigin = useRef({ x: 0.72, y: 0.82 });
  const stageLayoutRef = useRef(stageLayout);
  stageLayoutRef.current = stageLayout;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          dragOrigin.current = { x: xRatio, y: yRatio };
        },
        onPanResponderMove: (_evt, gesture) => {
          const w = Math.max(1, stageLayoutRef.current.width);
          const h = Math.max(1, stageLayoutRef.current.height);
          setXRatio(Math.max(0.08, Math.min(0.92, dragOrigin.current.x + gesture.dx / w)));
          setYRatio(Math.max(0.08, Math.min(0.92, dragOrigin.current.y + gesture.dy / h)));
        },
      }),
    [xRatio, yRatio]
  );

  const handlePadMessage = (rawData: string) => {
    try {
      const parsed = JSON.parse(rawData);
      if (!parsed || typeof parsed !== 'object') return;
      if (parsed.type === 'cleared') {
        setSignature(null);
        return;
      }
      if (parsed.type === 'signature' && typeof parsed.dataUrl === 'string' && parsed.dataUrl.startsWith('data:image/png;base64,')) {
        const bytes = base64ToUint8Array(parsed.dataUrl);
        if (!hasValidImageSignature(bytes, 'image/png')) return;
        setSignature({
          dataUrl: parsed.dataUrl,
          bytes,
          mime: 'image/png',
          width: Math.max(1, Number(parsed.width) || 300),
          height: Math.max(1, Number(parsed.height) || 120),
        });
        setErrorMsg(null);
      }
    } catch {
      // Ignore malformed WebView bridge payloads
    }
  };

  const handlePickImage = async () => {
    setErrorMsg(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['image/png', 'image/jpeg'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      if ((asset.size || 0) > MAX_SIG_IMAGE_BYTES) {
        setErrorMsg('Signature image must be smaller than 10 MB.');
        return;
      }
      const base64 = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      const bytes = base64ToUint8Array(base64);
      const isPng = hasValidImageSignature(bytes, 'image/png');
      const isJpeg = hasValidImageSignature(bytes, 'image/jpeg');
      if (!isPng && !isJpeg) {
        setErrorMsg('Choose a valid PNG or JPEG image file.');
        return;
      }
      const mime: 'image/png' | 'image/jpeg' = isPng ? 'image/png' : 'image/jpeg';
      Image.getSize(
        asset.uri,
        (w, h) => {
          setSignature({
            dataUrl: `data:${mime};base64,${base64}`,
            bytes,
            mime,
            width: Math.max(1, w || 300),
            height: Math.max(1, h || 120),
          });
        },
        () => {
          setSignature({
            dataUrl: `data:${mime};base64,${base64}`,
            bytes,
            mime,
            width: 300,
            height: 120,
          });
        }
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load signature image.');
    }
  };

  const handleApplyAndPreview = async () => {
    if (!signature) {
      setErrorMsg('Draw a signature or import a PNG/JPEG image first.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    setSavedCopy(null);
    try {
      const sourceBase64 = sourceUri.startsWith('content://') && FileSystem.StorageAccessFramework?.readAsStringAsync
        ? await FileSystem.StorageAccessFramework.readAsStringAsync(sourceUri, { encoding: FileSystem.EncodingType.Base64 })
        : await FileSystem.readAsStringAsync(sourceUri, { encoding: FileSystem.EncodingType.Base64 });

      const sourceBytes = base64ToUint8Array(sourceBase64);
      if (sourceBytes.length === 0 || sourceBytes.length > MAX_PDF_SIGN_BYTES) {
        throw new Error('This PDF exceeds the 100 MB signing limit or could not be read.');
      }

      const result = await embedSignatureInPdf({
        sourceBytes,
        signatureBytes: signature.bytes,
        signatureMime: signature.mime,
        signatureWidth: signature.width,
        signatureHeight: signature.height,
        pageNumber: targetPage,
        requestedWidth: sigWidth,
        xRatio,
        yRatio,
      });

      const signedName = defaultSignedName(book.originalName || book.title);
      setPendingSignedPdf({
        bytes: result.bytes,
        name: signedName,
        size: result.bytes.length,
        pageNumber: result.appliedPage,
        pageCount: result.pageCount,
      });
      setStep('review');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to apply signature to PDF.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSignedCopy = async () => {
    if (!pendingSignedPdf) {
      await handleApplyAndPreview();
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const outBase64 = uint8ArrayToBase64(pendingSignedPdf.bytes);
      const signedName = pendingSignedPdf.name;
      let destUri: string;

      if (Platform.OS === 'android' && FileSystem.StorageAccessFramework?.requestDirectoryPermissionsAsync) {
        const perm = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
        if (!perm.granted || !perm.directoryUri) {
          setSaving(false);
          return;
        }
        const createdUri = await FileSystem.StorageAccessFramework.createFileAsync(
          perm.directoryUri,
          signedName.replace(/\.pdf$/i, ''),
          'application/pdf'
        );
        if (createdUri === sourceUri) {
          throw new Error('Choose a separate filename or folder so the original PDF is preserved.');
        }
        await FileSystem.writeAsStringAsync(createdUri, outBase64, {
          encoding: FileSystem.EncodingType.Base64,
        });
        destUri = createdUri;
      } else {
        const dir = `${FileSystem.documentDirectory || ''}signed_pdfs/`;
        await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
        destUri = `${dir}${Date.now()}_${signedName}`;
        if (destUri === sourceUri) {
          throw new Error('Cannot overwrite the original PDF.');
        }
        await FileSystem.writeAsStringAsync(destUri, outBase64, {
          encoding: FileSystem.EncodingType.Base64,
        });
      }

      setSavedCopy({ uri: destUri, name: signedName, size: pendingSignedPdf.size });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save signed PDF.');
    } finally {
      setSaving(false);
    }
  };

  const handleOpenSignedCopy = async () => {
    if (!savedCopy) return;
    try {
      const signedBook = createDirectOpenBook(savedCopy.uri, savedCopy.name, savedCopy.size, 'pdf');
      await useReaderStore.getState().openBook(signedBook);
      onClose();
      router.replace({ pathname: '/reader', params: { bookId: signedBook.id } });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Saved copy could not be opened.');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: 'rgba(0, 0, 0, 0.55)' }]}>
        <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.borderSubtle }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>Sign PDF</Text>
            <TouchableOpacity onPress={onClose} accessibilityLabel="Close PDF signing" hitSlop={8} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.text} />
            </TouchableOpacity>
          </View>

          <Text style={[styles.notice, { color: colors.textSecondary, backgroundColor: colors.surfaceElevated }]}>
            Visual image signature only — no cryptographic certificate is attached. Always saves as a new PDF copy.
          </Text>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {step === 'edit' ? (
              <>
            <View style={styles.tabs}>
              <TouchableOpacity
                style={[styles.tabBtn, { backgroundColor: mode === 'draw' ? colors.accent : colors.surfaceElevated }]}
                onPress={() => setMode('draw')}
              >
                <Text style={{ color: mode === 'draw' ? colors.accentForeground : colors.text, fontWeight: '600', fontSize: 13 }}>
                  Draw
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.tabBtn, { backgroundColor: mode === 'image' ? colors.accent : colors.surfaceElevated }]}
                onPress={() => setMode('image')}
              >
                <Text style={{ color: mode === 'image' ? colors.accentForeground : colors.text, fontWeight: '600', fontSize: 13 }}>
                  Import PNG / JPG
                </Text>
              </TouchableOpacity>
            </View>

            {mode === 'draw' ? (
              <View>
                <View style={[styles.padBox, { borderColor: colors.borderSubtle }]}>
                  <WebView
                    ref={padRef}
                    {...READER_WEBVIEW_PROPS}
                    source={{ html: SIGNATURE_PAD_HTML }}
                    onMessage={(ev) => handlePadMessage(ev.nativeEvent.data)}
                    scrollEnabled={false}
                    style={styles.padWebView}
                  />
                </View>
                <View style={styles.rowActions}>
                  <TouchableOpacity
                    style={[styles.smallBtn, { borderColor: colors.borderSubtle, backgroundColor: colors.surfaceElevated }]}
                    onPress={() => padRef.current?.injectJavaScript('window.__undoPad && window.__undoPad(); true;')}
                  >
                    <Text style={[styles.smallBtnText, { color: colors.text }]}>Undo</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.smallBtn, { borderColor: colors.borderSubtle, backgroundColor: colors.surfaceElevated }]}
                    onPress={() => padRef.current?.injectJavaScript('window.__clearPad && window.__clearPad(); true;')}
                  >
                    <Text style={[styles.smallBtnText, { color: colors.text }]}>Clear</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={styles.importBox}>
                <TouchableOpacity
                  style={[styles.importBtn, { borderColor: colors.accent, backgroundColor: colors.surfaceElevated }]}
                  onPress={handlePickImage}
                >
                  <Ionicons name="image-outline" size={20} color={colors.accent} style={{ marginRight: 8 }} />
                  <Text style={{ color: colors.text, fontWeight: '600' }}>Choose PNG or JPEG signature</Text>
                </TouchableOpacity>
                {signature && (
                  <Image source={{ uri: signature.dataUrl }} style={styles.previewImg} resizeMode="contain" />
                )}
              </View>
            )}

            <View style={styles.controlsRow}>
              <View style={styles.stepperGroup}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Page ({targetPage}/{safeTotalPages})</Text>
                <View style={styles.stepper}>
                  <TouchableOpacity hitSlop={6} accessibilityLabel="Previous signature page" style={[styles.stepBtn, { borderColor: colors.borderSubtle }]} onPress={() => setTargetPage((p) => Math.max(1, p - 1))}>
                    <Text style={{ color: colors.text, fontWeight: '700' }}>-</Text>
                  </TouchableOpacity>
                  <TouchableOpacity hitSlop={6} accessibilityLabel="Next signature page" style={[styles.stepBtn, { borderColor: colors.borderSubtle }]} onPress={() => setTargetPage((p) => Math.min(safeTotalPages, p + 1))}>
                    <Text style={{ color: colors.text, fontWeight: '700' }}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <View style={styles.stepperGroup}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Width ({sigWidth} pt)</Text>
                <View style={styles.stepper}>
                  <TouchableOpacity hitSlop={6} accessibilityLabel="Decrease signature width" style={[styles.stepBtn, { borderColor: colors.borderSubtle }]} onPress={() => setSigWidth((w) => Math.max(80, w - 20))}>
                    <Text style={{ color: colors.text, fontWeight: '700' }}>-</Text>
                  </TouchableOpacity>
                  <TouchableOpacity hitSlop={6} accessibilityLabel="Increase signature width" style={[styles.stepBtn, { borderColor: colors.borderSubtle }]} onPress={() => setSigWidth((w) => Math.min(320, w + 20))}>
                    <Text style={{ color: colors.text, fontWeight: '700' }}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>

            <Text style={[styles.label, { color: colors.textSecondary, marginBottom: 6 }]}>Drag signature position on page</Text>
            <View
              style={[styles.stage, { borderColor: colors.borderSubtle }]}
              onLayout={(e) => setStageLayout({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
            >
              <Text style={[styles.stageWatermark, { color: colors.textMuted }]}>Page {targetPage}</Text>
              <View
                {...panResponder.panHandlers}
                style={[
                  styles.stageHandle,
                  {
                    borderColor: colors.accent,
                    backgroundColor: colors.accentSoft,
                    left: `${Math.round(xRatio * 100)}%`,
                    top: `${Math.round(yRatio * 100)}%`,
                  },
                ]}
              >
                {signature ? (
                  <Image source={{ uri: signature.dataUrl }} style={styles.stageImg} resizeMode="contain" />
                ) : (
                  <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '700' }}>Signature</Text>
                )}
              </View>
            </View>

            {errorMsg && <Text style={[styles.errorText, { color: colors.error }]}>{errorMsg}</Text>}
              </>
            ) : (
              <View style={[styles.savedBox, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle }]}>
                <Text style={[styles.title, { color: colors.text, fontSize: 15 }]}>Review Signed PDF</Text>
                <Text style={[styles.savedText, { color: colors.textSecondary }]}>
                  File: {pendingSignedPdf?.name} · Signed Page {pendingSignedPdf?.pageNumber} of {pendingSignedPdf?.pageCount} ({Math.max(1, Math.round((pendingSignedPdf?.size || 0) / 1024))} KB)
                </Text>
                {signature && (
                  <View style={[styles.stage, { borderColor: colors.borderSubtle, height: 150 }]}>
                    <Text style={[styles.stageWatermark, { color: colors.textMuted }]}>Signed Page {pendingSignedPdf?.pageNumber}</Text>
                    <View
                      style={[
                        styles.stageHandle,
                        {
                          borderColor: colors.accent,
                          backgroundColor: colors.accentSoft,
                          left: `${Math.round(xRatio * 100)}%`,
                          top: `${Math.round(yRatio * 100)}%`,
                        },
                      ]}
                    >
                      <Image source={{ uri: signature.dataUrl }} style={styles.stageImg} resizeMode="contain" />
                    </View>
                  </View>
                )}
                {errorMsg && <Text style={[styles.errorText, { color: colors.error }]}>{errorMsg}</Text>}
                {savedCopy && (
                  <View style={[styles.savedBox, { backgroundColor: colors.surface, borderColor: colors.accent }]}>
                    <Text style={[styles.savedText, { color: colors.text }]}>Saved copy: {savedCopy.name}</Text>
                    <TouchableOpacity style={[styles.openCopyBtn, { backgroundColor: colors.accent }]} onPress={handleOpenSignedCopy}>
                      <Text style={{ color: colors.accentForeground, fontWeight: '700', fontSize: 13 }}>Open Signed Copy</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity
              style={[styles.footerBtn, { borderColor: colors.borderSubtle, backgroundColor: colors.surfaceElevated }]}
              onPress={step === 'review' ? () => setStep('edit') : onClose}
            >
              <Text style={{ color: colors.text, fontWeight: '600' }}>{step === 'review' ? 'Back to Edit' : 'Close'}</Text>
            </TouchableOpacity>
            {step === 'edit' ? (
              <TouchableOpacity
                style={[styles.footerBtn, { backgroundColor: colors.accent, borderColor: colors.accent }]}
                onPress={handleApplyAndPreview}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={colors.accentForeground} />
                ) : (
                  <Text style={{ color: colors.accentForeground, fontWeight: '700' }}>Apply &amp; Review</Text>
                )}
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.footerBtn, { backgroundColor: colors.accent, borderColor: colors.accent }]}
                onPress={handleSaveSignedCopy}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={colors.accentForeground} />
                ) : (
                  <Text style={{ color: colors.accentForeground, fontWeight: '700' }}>Save Signed Copy</Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: 16 },
  sheet: { borderRadius: 16, borderWidth: 1, maxHeight: '90%', padding: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  title: { fontSize: 18, fontWeight: '700' },
  closeBtn: { padding: 4 },
  notice: { fontSize: 12, lineHeight: 16, padding: 10, borderRadius: 8, marginBottom: 10 },
  body: { paddingBottom: 8 },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  padBox: { height: 140, borderRadius: 10, borderWidth: 1, overflow: 'hidden', backgroundColor: '#FFFFFF' },
  padWebView: { flex: 1, backgroundColor: '#FFFFFF' },
  rowActions: { flexDirection: 'row', gap: 8, marginTop: 8, justifyContent: 'flex-end' },
  smallBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  smallBtnText: { fontSize: 12, fontWeight: '600' },
  importBox: { alignItems: 'center', gap: 10, paddingVertical: 10 },
  importBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 10, borderWidth: 1 },
  previewImg: { width: '100%', height: 90, backgroundColor: '#FFFFFF', borderRadius: 8 },
  controlsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 12, marginBottom: 10 },
  stepperGroup: { flex: 1 },
  label: { fontSize: 12, fontWeight: '600', marginBottom: 4 },
  stepper: { flexDirection: 'row', gap: 8 },
  stepBtn: { flex: 1, height: 34, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stage: { height: 180, borderRadius: 10, borderWidth: 1, backgroundColor: '#FFFFFF', position: 'relative', overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  stageWatermark: { fontSize: 13, fontWeight: '600' },
  stageHandle: { position: 'absolute', width: 92, height: 40, marginLeft: -46, marginTop: -20, borderRadius: 6, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', padding: 2 },
  stageImg: { width: '100%', height: '100%' },
  errorText: { fontSize: 12, fontWeight: '600', marginTop: 8 },
  savedBox: { marginTop: 10, padding: 10, borderRadius: 10, borderWidth: 1, gap: 8 },
  savedText: { fontSize: 12, fontWeight: '600' },
  openCopyBtn: { paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  footer: { flexDirection: 'row', gap: 10, marginTop: 12 },
  footerBtn: { flex: 1, paddingVertical: 11, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
