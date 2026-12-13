import React, { useState } from 'react';
import {
  View, Text, StyleSheet, Modal, TouchableOpacity, TextInput, ScrollView, KeyboardAvoidingView, Platform,
} from 'react-native';
import Icon from '@expo/vector-icons/MaterialIcons';
import { COLORS } from '../data/theme';
import { confirmAsync } from '../utils/dialogs';
import { fmt } from '../utils/text';

// Hoja para elegir en qué máquina se hace el ejercicio (p. ej. la polea de otro
// gimnasio). Cada máquina tiene sus propios pesos y récords.
export default function MachineSheet({
  visible, exerciseName, currentVariantId, variants, recordText, onSelect, onAdd, onRename, onDelete, onClose, t,
}) {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');

  const close = () => { setNewName(''); setEditingId(null); onClose(); };

  const add = async () => {
    const name = newName.trim();
    if (!name) return;
    setNewName('');
    await onAdd(name);
  };

  const startEdit = (v) => { setEditingId(v.id); setEditName(v.name); };
  const saveEdit = async () => {
    const name = editName.trim();
    if (name) await onRename(editingId, name);
    setEditingId(null);
  };

  const remove = async (v) => {
    const ok = await confirmAsync(
      fmt(t.deleteMachineQ, { name: v.name }),
      t.deleteMachineMsg,
      { confirmText: t.delete, cancelText: t.cancel, destructive: true },
    );
    if (ok) await onDelete(v.id);
  };

  const Row = ({ selected, title, sub, onPress, children }) => (
    <TouchableOpacity style={[styles.row, selected && styles.rowSel]} onPress={onPress} activeOpacity={0.85}>
      <Icon name={selected ? 'radio-button-checked' : 'radio-button-unchecked'} size={22} color={selected ? COLORS.orange : COLORS.textSecondary} />
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, selected && { color: COLORS.orange }]} numberOfLines={2}>{title}</Text>
        <Text style={styles.rowSub}>{sub}</Text>
      </View>
      {children}
    </TouchableOpacity>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t.machineTitle}</Text>
              <Text style={styles.subtitle} numberOfLines={1}>{exerciseName}</Text>
            </View>
            <TouchableOpacity onPress={close} style={styles.closeBtn} accessibilityLabel={t.cancel}>
              <Icon name="close" size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>
          <Text style={styles.hint}>{t.machineHint}</Text>

          <ScrollView style={{ flexGrow: 0, maxHeight: 360 }} contentContainerStyle={{ gap: 8 }} keyboardShouldPersistTaps="handled">
            <Row
              selected={!currentVariantId}
              title={t.originalMachine}
              sub={recordText(null)}
              onPress={() => onSelect(null)}
            />
            {variants.map((v) => (
              editingId === v.id ? (
                <View key={v.id} style={[styles.row, styles.rowSel]}>
                  <TextInput
                    style={styles.editInput}
                    value={editName}
                    onChangeText={setEditName}
                    autoFocus
                    maxLength={40}
                    selectionColor={COLORS.orange}
                    onSubmitEditing={saveEdit}
                  />
                  <TouchableOpacity onPress={saveEdit} style={styles.iconBtn} accessibilityLabel={t.saveChanges}>
                    <Icon name="check" size={20} color={COLORS.green} />
                  </TouchableOpacity>
                </View>
              ) : (
                <Row
                  key={v.id}
                  selected={currentVariantId === v.id}
                  title={v.name}
                  sub={recordText(v.id)}
                  onPress={() => onSelect(v)}
                >
                  <TouchableOpacity onPress={() => startEdit(v)} style={styles.iconBtn} hitSlop={6} accessibilityLabel={t.edit}>
                    <Icon name="edit" size={18} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => remove(v)} style={styles.iconBtn} hitSlop={6} accessibilityLabel={t.delete}>
                    <Icon name="delete-outline" size={18} color="#ef4444" />
                  </TouchableOpacity>
                </Row>
              )
            ))}
          </ScrollView>

          <Text style={styles.label}>{t.addMachine}</Text>
          <View style={styles.addRow}>
            <TextInput
              style={styles.addInput}
              value={newName}
              onChangeText={setNewName}
              placeholder={t.machineNamePlaceholder}
              placeholderTextColor={COLORS.textMuted}
              maxLength={40}
              selectionColor={COLORS.orange}
              onSubmitEditing={add}
              returnKeyType="done"
            />
            <TouchableOpacity
              style={[styles.addBtn, !newName.trim() && { opacity: 0.4 }]}
              onPress={add}
              disabled={!newName.trim()}
              accessibilityLabel={t.addMachine}
            >
              <Icon name="add" size={22} color={COLORS.white} />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: COLORS.background, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 28, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  title: { color: COLORS.white, fontSize: 18, fontWeight: '700' },
  subtitle: { color: COLORS.textSecondary, fontSize: 13, marginTop: 2 },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center' },
  hint: { color: COLORS.textMuted, fontSize: 12, lineHeight: 17 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.card,
    borderRadius: 14, padding: 12, borderWidth: 1, borderColor: 'transparent',
  },
  rowSel: { borderColor: COLORS.orange },
  rowTitle: { color: COLORS.white, fontSize: 15, fontWeight: '700' },
  rowSub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  iconBtn: { width: 34, height: 34, borderRadius: 10, backgroundColor: COLORS.cardDark, alignItems: 'center', justifyContent: 'center' },
  editInput: {
    flex: 1, color: COLORS.white, fontSize: 15, backgroundColor: COLORS.inputBg, borderRadius: 10,
    paddingHorizontal: 12, paddingVertical: 9,
  },
  label: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 4 },
  addRow: { flexDirection: 'row', gap: 10 },
  addInput: {
    flex: 1, backgroundColor: COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border,
    color: COLORS.white, fontSize: 15, paddingHorizontal: 14, paddingVertical: 12,
  },
  addBtn: { width: 48, borderRadius: 12, backgroundColor: COLORS.orange, alignItems: 'center', justifyContent: 'center' },
});
