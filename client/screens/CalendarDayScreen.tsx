import { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRoute, useNavigation } from '@react-navigation/native';
import { ThemedView } from '../components/ThemedView';
import { ThemedText } from '../components/ThemedText';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { useTheme } from '../hooks/useTheme';
import { api } from '../lib/api';
import { t } from '../lib/i18n';
import { Spacing, BorderRadius, FontSize } from '../constants/theme';
import { Feather } from '@expo/vector-icons';

export function CalendarDayScreen() {
  const route = useRoute<any>();
  const navigation = useNavigation();
  const { date } = route.params;
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [diaryPain, setDiaryPain] = useState(5);
  const [diaryFatigue, setDiaryFatigue] = useState(5);
  const [diarySleep, setDiarySleep] = useState(5);
  const [diaryTrained, setDiaryTrained] = useState(0);
  const [diaryMemo, setDiaryMemo] = useState('');
  const [savingDiary, setSavingDiary] = useState(false);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const loadData = async () => {
    try {
      console.log('Loading data for date:', date);
      const response = await api.calendar.day(date);
      console.log('Received response:', JSON.stringify(response, null, 2).substring(0, 500));
      setData(response);
      if (response.diary) {
        setDiaryPain(response.diary.pain);
        setDiaryFatigue(response.diary.fatigue);
        setDiarySleep(response.diary.sleep);
        setDiaryTrained(response.diary.trained);
        setDiaryMemo(response.diary.memo || '');
      }
    } catch (e) {
      console.error('Failed to load day data:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [date]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const generatePlan = async () => {
    setGenerating(true);
    try {
      const result = await api.calendar.generatePlan(date);
      console.log('Generate plan result:', result);
      await loadData();
      console.log('Data reloaded after generate');
    } catch (e) {
      console.error('Failed to generate plan:', e);
    } finally {
      setGenerating(false);
    }
  };

  const saveDiary = async () => {
    setSavingDiary(true);
    try {
      await api.calendar.saveDiary(date, {
        pain: diaryPain,
        fatigue: diaryFatigue,
        sleep: diarySleep,
        trained: diaryTrained,
        memo: diaryMemo,
      });
      loadData();
    } catch (e) {
      console.error('Failed to save diary:', e);
    } finally {
      setSavingDiary(false);
    }
  };

  const formattedDate = new Date(date + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + 100 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <Pressable onPress={() => navigation.goBack()} style={styles.backButton}>
          <Feather name="arrow-left" size={24} color={colors.text} />
        </Pressable>

        <ThemedText variant="heading" style={styles.dateTitle}>{formattedDate}</ThemedText>

        <Card style={styles.card}>
          <ThemedText variant="label">{t('calendarDay.dailyPlan')}</ThemedText>
          {data?.plan ? (
            <View style={styles.planContent}>
              {['workout', 'recovery', 'nutrition'].map((category) => (
                <View key={category} style={styles.category}>
                  <ThemedText variant="secondary" style={styles.categoryTitle}>
                    {t(`calendarDay.${category}`)}
                  </ThemedText>
                  {data.plan[category]?.map((item: any, i: number) => (
                    <View key={i} style={styles.planItem}>
                      <ThemedText>{item.title}</ThemedText>
                      <ThemedText variant="muted">{item.details}</ThemedText>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          ) : (
            <View style={styles.emptyPlan}>
              <ThemedText variant="muted">{t('calendarDay.noPlan')}</ThemedText>
              <Button
                title={t('calendarDay.generatePlan')}
                onPress={generatePlan}
                loading={generating}
                style={styles.generateButton}
              />
            </View>
          )}
        </Card>

        {data?.checklist && data.checklist.length > 0 ? (
          <Card style={styles.card}>
            <ThemedText variant="label">{t('calendarDay.checklist')}</ThemedText>
            {data.checklist.map((item: any) => (
              <View key={item.id} style={styles.checklistItem}>
                <Feather
                  name={item.completed ? 'check-circle' : 'circle'}
                  size={20}
                  color={item.completed ? colors.success : colors.textMuted}
                />
                <View style={styles.checklistText}>
                  <ThemedText style={item.completed && styles.completedText}>{item.title}</ThemedText>
                </View>
              </View>
            ))}
          </Card>
        ) : null}

        <Card style={styles.card}>
          <ThemedText variant="label">{t('calendarDay.diary')}</ThemedText>
          
          <View style={styles.sliderRow}>
            <ThemedText>{t('calendarDay.painLevel')}: {diaryPain}</ThemedText>
            <View style={styles.sliderButtons}>
              <Pressable onPress={() => setDiaryPain(Math.max(0, diaryPain - 1))} style={styles.sliderBtn}>
                <Feather name="minus" size={20} color={colors.text} />
              </Pressable>
              <ThemedText style={styles.sliderValue}>{diaryPain}</ThemedText>
              <Pressable onPress={() => setDiaryPain(Math.min(10, diaryPain + 1))} style={styles.sliderBtn}>
                <Feather name="plus" size={20} color={colors.text} />
              </Pressable>
            </View>
          </View>

          <View style={styles.sliderRow}>
            <ThemedText>{t('calendarDay.fatigueLevel')}: {diaryFatigue}</ThemedText>
            <View style={styles.sliderButtons}>
              <Pressable onPress={() => setDiaryFatigue(Math.max(0, diaryFatigue - 1))} style={styles.sliderBtn}>
                <Feather name="minus" size={20} color={colors.text} />
              </Pressable>
              <ThemedText style={styles.sliderValue}>{diaryFatigue}</ThemedText>
              <Pressable onPress={() => setDiaryFatigue(Math.min(10, diaryFatigue + 1))} style={styles.sliderBtn}>
                <Feather name="plus" size={20} color={colors.text} />
              </Pressable>
            </View>
          </View>

          <View style={styles.sliderRow}>
            <ThemedText>{t('calendarDay.sleepQuality')}: {diarySleep}</ThemedText>
            <View style={styles.sliderButtons}>
              <Pressable onPress={() => setDiarySleep(Math.max(0, diarySleep - 1))} style={styles.sliderBtn}>
                <Feather name="minus" size={20} color={colors.text} />
              </Pressable>
              <ThemedText style={styles.sliderValue}>{diarySleep}</ThemedText>
              <Pressable onPress={() => setDiarySleep(Math.min(10, diarySleep + 1))} style={styles.sliderBtn}>
                <Feather name="plus" size={20} color={colors.text} />
              </Pressable>
            </View>
          </View>

          <View style={styles.trainedRow}>
            <ThemedText>{t('calendarDay.didYouTrain')}</ThemedText>
            <View style={styles.trainedButtons}>
              <Pressable
                onPress={() => setDiaryTrained(1)}
                style={[styles.trainedBtn, diaryTrained === 1 && { backgroundColor: colors.success }]}
              >
                <ThemedText style={diaryTrained === 1 && { color: '#fff' }}>{t('common.yes')}</ThemedText>
              </Pressable>
              <Pressable
                onPress={() => setDiaryTrained(0)}
                style={[styles.trainedBtn, diaryTrained === 0 && { backgroundColor: colors.error }]}
              >
                <ThemedText style={diaryTrained === 0 && { color: '#fff' }}>{t('common.no')}</ThemedText>
              </Pressable>
            </View>
          </View>

          <Input
            label={t('calendarDay.notes')}
            placeholder={t('calendarDay.notesPlaceholder')}
            value={diaryMemo}
            onChangeText={setDiaryMemo}
            multiline
            numberOfLines={3}
          />

          <Button
            title={t('calendarDay.saveDiary')}
            onPress={saveDiary}
            loading={savingDiary}
          />
        </Card>
      </ScrollView>
    </ThemedView>
  );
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
  dateTitle: {
    marginBottom: Spacing.xl,
  },
  card: {
    marginBottom: Spacing.lg,
  },
  planContent: {
    marginTop: Spacing.md,
  },
  category: {
    marginBottom: Spacing.md,
  },
  categoryTitle: {
    fontWeight: 'bold',
    marginBottom: Spacing.sm,
  },
  planItem: {
    marginLeft: Spacing.md,
    marginBottom: Spacing.sm,
  },
  emptyPlan: {
    marginTop: Spacing.md,
  },
  generateButton: {
    marginTop: Spacing.md,
  },
  checklistItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  checklistText: {
    flex: 1,
  },
  completedText: {
    textDecorationLine: 'line-through',
    opacity: 0.6,
  },
  sliderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.md,
  },
  sliderButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  sliderBtn: {
    padding: Spacing.sm,
  },
  sliderValue: {
    width: 30,
    textAlign: 'center',
    fontWeight: 'bold',
  },
  trainedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.md,
  },
  trainedButtons: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  trainedBtn: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: '#ccc',
  },
});
