import React, { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, Modal, TouchableOpacity, FlatList, TextInput,
} from 'react-native';
import Icon from '@expo/vector-icons/MaterialIcons';
import { COLORS } from '../data/theme';
import { getExerciseText, getCategoryLabel } from '../data/exercises';
import { findSubstitutes, primaryMuscle, similarityLevel } from '../utils/substitutes';
import { normalizeText } from '../utils/routineFormat';
import { fmt } from '../utils/text';
import ExerciseThumb from './ExerciseThumb';

const LEVEL_COLORS = { high: COLORS.green, medium: COLORS.orange, low: COLORS.textSecondary };

// Hoja para cambiar un ejercicio del entreno por otro equivalente.
// `original` es el ejercicio de la rutina (aunque ya se haya cambiado antes),
// así las alternativas siempre se calculan respecto a él.
export default function SwapExerciseSheet({
  visible, original, currentId, allExercises, excludeIds, onSelect, onClose, t, language,
}) {
  const [search, setSearch] = useState('');

  const muscleLabels = useMemo(() => {
    const map = {};
    (t.musclesList || []).forEach((m) => { map[m.key] = m.label; });
    return map;
  }, [t.musclesList]);

  const primary = primaryMuscle(original);
  const candidates = useMemo(() => (
    original ? findSubstitutes(original, allExercises, { excludeIds: [...excludeIds, currentId] }) : []
  ), [original, allExercises, excludeIds, currentId]);

  const filtered = useMemo(() => {
    const q = normalizeText(search);
    if (!q) return candidates;
    return candidates.filter((c) => normalizeText(`${getExerciseText(c.exercise, language).name} ${c.exercise.name}`).includes(q));
  }, [candidates, search, language]);

  const swapped = original && currentId !== original.id;

  const close = () => { setSearch(''); onClose(); };
  const pick = (ex) => { setSearch(''); onSelect(ex); };

  const levelLabel = { high: t.similarHigh, medium: t.similarMedium, low: t.similarLow };

  const renderItem = ({ item }) => {
    const ex = item.exercise;
    const top = Object.entries(ex.muscles || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([k, v]) => `${muscleLabels[k] || k} ${Math.round(v * 100)}%`)
      .join(' · ');
    const level = similarityLevel(item.similarity);
    return (
      <TouchableOpacity style={styles.row} onPress={() => pick(ex)} activeOpacity={0.8}>
        <ExerciseThumb exercise={ex} size={46} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={2}>{getExerciseText(ex, language).name}</Text>
          <Text style={styles.sub} numberOfLines={1}>{getCategoryLabel(ex.category, t)} · {top}</Text>
        </View>
        <View style={[styles.badge, { borderColor: LEVEL_COLORS[level] }]}>
          <Text style={[styles.badgePct, { color: LEVEL_COLORS[level] }]}>{Math.round(item.similarity * 100)}%</Text>
          <Text style={[styles.badgeText, { color: LEVEL_COLORS[level] }]}>{levelLabel[level]}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{t.swapExercise}</Text>
              {!!primary && (
                <Text style={styles.subtitle}>{fmt(t.swapSubtitle, { muscle: muscleLabels[primary] || primary })}</Text>
              )}
            </View>
            <TouchableOpacity onPress={close} style={styles.closeBtn} accessibilityLabel={t.cancel}>
              <Icon name="close" size={18} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          {swapped && (
            <TouchableOpacity style={styles.revert} onPress={() => pick(original)} activeOpacity={0.85}>
              <Icon name="undo" size={20} color={COLORS.orange} />
              <ExerciseThumb exercise={original} size={36} radius={8} />
              <View style={{ flex: 1 }}>
                <Text style={styles.revertLabel}>{t.backToOriginal}</Text>
                <Text style={styles.name} numberOfLines={1}>{getExerciseText(original, language).name}</Text>
              </View>
            </TouchableOpacity>
          )}

          <View style={styles.searchBar}>
            <Icon name="search" size={18} color={COLORS.textSecondary} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder={t.searchExercises}
              placeholderTextColor={COLORS.textSecondary}
              selectionColor={COLORS.orange}
            />
          </View>

          <FlatList
            data={filtered}
            keyExtractor={(c) => c.exercise.id}
            renderItem={renderItem}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 24, gap: 8 }}
            ListEmptyComponent={<Text style={styles.empty}>{t.noSubstitutes}</Text>}
            initialNumToRender={12}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: {
    flex: 1, marginTop: 70, backgroundColor: COLORS.background,
    borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 16, paddingTop: 18, gap: 12,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingHorizontal: 4 },
  title: { color: COLORS.white, fontSize: 18, fontWeight: '700' },
  subtitle: { color: COLORS.textSecondary, fontSize: 13, marginTop: 3 },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center' },
  revert: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14,
    backgroundColor: COLORS.orange + '1f', borderWidth: 1, borderColor: COLORS.orange + '55',
  },
  revertLabel: { color: COLORS.orange, fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.card, borderRadius: 12,
    paddingHorizontal: 12, borderWidth: 1, borderColor: COLORS.border,
  },
  searchInput: { flex: 1, color: COLORS.white, fontSize: 15, paddingVertical: 10, outlineStyle: 'none' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.card, borderRadius: 14, padding: 10 },
  name: { color: COLORS.white, fontSize: 15, fontWeight: '600' },
  sub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 3 },
  badge: { alignItems: 'center', borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4, minWidth: 62 },
  badgePct: { fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  badgeText: { fontSize: 9, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.3 },
  empty: { color: COLORS.textSecondary, textAlign: 'center', paddingVertical: 32 },
});
