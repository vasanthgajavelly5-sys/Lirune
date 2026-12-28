import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useThemeContext } from '@/theme/ThemeContext';

export const PRESET_COLORS = ['#C9B8FF', '#4ECDC4', '#FFB86C', '#FF6B6B', '#7DD3FC', '#A7F3D0', '#FDE047', '#F472B6'];

export interface CollectionFormModalProps {
  visible: boolean;
  mode: 'create' | 'rename';
  initialName?: string;
  initialColor?: string;
  onClose: () => void;
  onSubmit: (name: string, color: string) => Promise<void>;
}

export function CollectionFormModal({
  visible,
  mode,
  initialName = '',
  initialColor = PRESET_COLORS[0],
  onClose,
  onSubmit,
}: CollectionFormModalProps) {
  const { colors } = useThemeContext();
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor || PRESET_COLORS[0]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setName(initialName);
    setColor(initialColor || PRESET_COLORS[0]);
    setError(null);
    setSaving(false);
  }, [visible, initialName, initialColor]);

  if (!visible) return null;

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter a collection name.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit(trimmed, color);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save collection.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.box, { backgroundColor: colors.surfaceElevated, borderColor: colors.borderSubtle }]}>
          <Text style={[styles.title, { color: colors.text }]}>
            {mode === 'rename' ? 'Rename Collection' : 'New Collection'}
          </Text>

          <TextInput
            style={[styles.input, { color: colors.text, borderColor: colors.borderSubtle }]}
            placeholder="Collection name..."
            placeholderTextColor={colors.textMuted}
            value={name}
            onChangeText={(text) => {
              setName(text);
              if (error) setError(null);
            }}
            onSubmitEditing={() => {
              void handleSave();
            }}
            autoFocus
            maxLength={80}
          />

          {error ? (
            <Text style={[styles.errorText, { color: colors.error }]}>{error}</Text>
          ) : null}

          <Text style={[styles.colorLabel, { color: colors.textSecondary }]}>Color Tag</Text>
          <View style={styles.colorsRow}>
            {PRESET_COLORS.map((c) => (
              <TouchableOpacity
                key={c}
                hitSlop={8}
                accessibilityRole="radio"
                accessibilityState={{ selected: color === c }}
                accessibilityLabel={`Select color ${c}`}
                style={[styles.colorCircle, { backgroundColor: c }, color === c && { borderWidth: 3, borderColor: colors.text }]}
                onPress={() => setColor(c)}
              />
            ))}
          </View>

          <View style={styles.buttonsRow}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={saving}>
              <Text style={{ color: colors.textSecondary }}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBtn, { backgroundColor: colors.accent, opacity: saving ? 0.6 : 1 }]}
              onPress={() => {
                void handleSave();
              }}
              disabled={saving}
            >
              <Text style={{ color: colors.accentForeground, fontWeight: '600' }}>
                {mode === 'rename' ? 'Save' : 'Create'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  box: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 14,
  },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    marginBottom: 10,
  },
  errorText: {
    fontSize: 12,
    marginBottom: 10,
  },
  colorLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },
  colorsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  colorCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  buttonsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  cancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  saveBtn: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
  },
});
