import { useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ThemedView } from '../components/ThemedView';
import { ThemedText } from '../components/ThemedText';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { useTheme } from '../hooks/useTheme';
import { api } from '../lib/api';
import { t } from '../lib/i18n';
import { Spacing, BorderRadius } from '../constants/theme';
import { Feather } from '@expo/vector-icons';

const BODY_PARTS = ['Knee', 'Shoulder', 'Ankle', 'Back', 'Hamstring', 'Hip', 'Calf', 'Elbow', 'Wrist', 'Other'];
const SIDES = ['left', 'right', 'both'];
const DURATIONS = ['justStarted', 'lessThan1Week', '1to2Weeks', '2to4Weeks', '1to3Months', 'moreThan3Months'];
const STAGES = ['acute', 'subacute', 'recovery', 'returnToSport'];

export function SurveyScreen() {
  const [bodyPart, setBodyPart] = useState('');
  const [side, setSide] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [duration, setDuration] = useState('');
  const [stage, setStage] = useState('recovery');
  const [pain, setPain] = useState(5);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const handleSubmit = async () => {
    if (!bodyPart) return;
    
    setLoading(true);
    try {
      await api.injuries.create({
        bodyPart,
        side: side || null,
        startDate,
        duration: duration || null,
        stage,
        pain,
        notes: notes || null,
      });
      navigation.navigate('Calendar');
    } catch (e) {
      console.error('Failed to create injury:', e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + 100 }]}
      >
        <Pressable onPress={() => navigation.goBack()} style={styles.backButton}>
          <Feather name="arrow-left" size={24} color={colors.text} />
        </Pressable>

        <ThemedText variant="heading">{t('survey.title')}</ThemedText>
        <ThemedText variant="muted" style={styles.subtitle}>{t('survey.subtitle')}</ThemedText>

        <Card style={styles.card}>
          <ThemedText variant="label">{t('survey.bodyPart')}</ThemedText>
          <View style={styles.optionsGrid}>
            {BODY_PARTS.map((part) => (
              <Pressable
                key={part}
                style={[
                  styles.optionButton,
                  { borderColor: colors.border },
                  bodyPart === part && { backgroundColor: colors.primary, borderColor: colors.primary },
                ]}
                onPress={() => setBodyPart(part)}
              >
                <ThemedText style={bodyPart === part && { color: '#fff' }}>
                  {t(`bodyParts.${part}`)}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </Card>

        <Card style={styles.card}>
          <ThemedText variant="label">{t('survey.side')}</ThemedText>
          <View style={styles.optionsRow}>
            {SIDES.map((s) => (
              <Pressable
                key={s}
                style={[
                  styles.optionButton,
                  { borderColor: colors.border },
                  side === s && { backgroundColor: colors.primary, borderColor: colors.primary },
                ]}
                onPress={() => setSide(s)}
              >
                <ThemedText style={side === s && { color: '#fff' }}>
                  {t(`survey.${s}`)}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </Card>

        <Card style={styles.card}>
          <ThemedText variant="label">{t('survey.stage')}</ThemedText>
          <View style={styles.optionsGrid}>
            {STAGES.map((s) => (
              <Pressable
                key={s}
                style={[
                  styles.optionButton,
                  styles.wideOption,
                  { borderColor: colors.border },
                  stage === s && { backgroundColor: colors.primary, borderColor: colors.primary },
                ]}
                onPress={() => setStage(s)}
              >
                <ThemedText style={stage === s && { color: '#fff' }}>
                  {t(`survey.${s}`)}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </Card>

        <Card style={styles.card}>
          <ThemedText variant="label">{t('survey.painLevel')}: {pain}/10</ThemedText>
          <View style={styles.painSlider}>
            <ThemedText variant="muted">{t('survey.noPain')}</ThemedText>
            <View style={styles.painButtons}>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((p) => (
                <Pressable
                  key={p}
                  style={[
                    styles.painButton,
                    pain === p && { backgroundColor: getPainColor(p, colors) },
                  ]}
                  onPress={() => setPain(p)}
                >
                  <ThemedText style={[styles.painText, pain === p && { color: '#fff' }]}>{p}</ThemedText>
                </Pressable>
              ))}
            </View>
            <ThemedText variant="muted">{t('survey.severePain')}</ThemedText>
          </View>
        </Card>

        <Card style={styles.card}>
          <Input
            label={t('survey.notes')}
            placeholder={t('survey.notesPlaceholder')}
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={4}
          />
        </Card>

        <Button
          title={t('survey.submit')}
          onPress={handleSubmit}
          loading={loading}
          disabled={!bodyPart}
          style={styles.submitButton}
        />
      </ScrollView>
    </ThemedView>
  );
}

function getPainColor(pain: number, colors: any) {
  if (pain <= 3) return colors.success;
  if (pain <= 6) return colors.warning;
  return colors.error;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: Spacing.lg,
  },
  backButton: {
    marginBottom: Spacing.md,
  },
  subtitle: {
    marginTop: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  card: {
    marginBottom: Spacing.lg,
  },
  optionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  optionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  optionButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  wideOption: {
    width: '48%',
  },
  painSlider: {
    marginTop: Spacing.md,
  },
  painButtons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    marginVertical: Spacing.sm,
  },
  painButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#ccc',
  },
  painText: {
    fontSize: 12,
  },
  submitButton: {
    marginTop: Spacing.lg,
  },
});
