import { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ThemedView } from '../components/ThemedView';
import { ThemedText } from '../components/ThemedText';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';
import { api } from '../lib/api';
import { t } from '../lib/i18n';
import { Spacing, BorderRadius, FontSize } from '../constants/theme';
import { Feather } from '@expo/vector-icons';

export function HomeScreen() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const navigation = useNavigation<any>();

  const loadData = async () => {
    try {
      const response = await api.home.dashboard();
      setData(response);
    } catch (e) {
      console.error('Failed to load home data:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const today = new Date().toISOString().split('T')[0];

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + 100 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.header}>
          <ThemedText variant="heading">
            {t('home.welcome')}, {user?.name || user?.email?.split('@')[0] || 'Athlete'}
          </ThemedText>
        </View>

        <Card style={styles.streakCard}>
          <View style={styles.streakContent}>
            <Feather name="zap" size={32} color={colors.warning} />
            <View style={styles.streakText}>
              <ThemedText style={[styles.streakNumber, { color: colors.warning }]}>
                {data?.streak || 0}
              </ThemedText>
              <ThemedText variant="secondary">{t('home.streak')}</ThemedText>
            </View>
          </View>
        </Card>

        <Card style={styles.card}>
          <ThemedText variant="label">{t('home.activeInjury')}</ThemedText>
          {data?.activeInjury ? (
            <View style={styles.injuryInfo}>
              <ThemedText variant="heading">{data.activeInjury.bodyPart}</ThemedText>
              <ThemedText variant="secondary">
                {data.activeInjury.side ? `${data.activeInjury.side} - ` : ''}{data.activeInjury.stage}
              </ThemedText>
            </View>
          ) : (
            <View style={styles.emptyState}>
              <ThemedText variant="muted">{t('home.noInjury')}</ThemedText>
              <Button
                title={t('survey.submit')}
                variant="secondary"
                size="sm"
                onPress={() => navigation.navigate('Survey')}
                style={styles.actionButton}
              />
            </View>
          )}
        </Card>

        <Card style={styles.card}>
          <ThemedText variant="label">{t('home.todaysPlan')}</ThemedText>
          <Button
            title={t('home.viewPlan')}
            variant="primary"
            onPress={() => navigation.navigate('CalendarDay', { date: today })}
            style={styles.actionButton}
          />
        </Card>

        {data?.todayDiary ? (
          <Card style={styles.card}>
            <ThemedText variant="label">{t('home.recentSurvey')}</ThemedText>
            <View style={styles.surveyStats}>
              <View style={styles.statItem}>
                <ThemedText variant="muted">{t('home.pain')}</ThemedText>
                <ThemedText style={[styles.statValue, { color: getPainColor(data.todayDiary.pain, colors) }]}>
                  {data.todayDiary.pain}/10
                </ThemedText>
              </View>
              <View style={styles.statItem}>
                <ThemedText variant="muted">{t('home.fatigue')}</ThemedText>
                <ThemedText style={styles.statValue}>{data.todayDiary.fatigue}/10</ThemedText>
              </View>
              <View style={styles.statItem}>
                <ThemedText variant="muted">{t('home.sleep')}</ThemedText>
                <ThemedText style={styles.statValue}>{data.todayDiary.sleep}/10</ThemedText>
              </View>
            </View>
          </Card>
        ) : null}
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
  header: {
    marginBottom: Spacing.xl,
  },
  streakCard: {
    marginBottom: Spacing.lg,
  },
  streakContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  streakText: {
    marginLeft: Spacing.lg,
  },
  streakNumber: {
    fontSize: FontSize.xxxl,
    fontWeight: 'bold',
  },
  card: {
    marginBottom: Spacing.lg,
  },
  injuryInfo: {
    marginTop: Spacing.md,
  },
  emptyState: {
    marginTop: Spacing.md,
  },
  actionButton: {
    marginTop: Spacing.md,
  },
  surveyStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: Spacing.md,
  },
  statItem: {
    alignItems: 'center',
  },
  statValue: {
    fontSize: FontSize.xl,
    fontWeight: 'bold',
    marginTop: Spacing.xs,
  },
});
