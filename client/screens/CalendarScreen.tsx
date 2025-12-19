import { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { ThemedView } from '../components/ThemedView';
import { ThemedText } from '../components/ThemedText';
import { Card } from '../components/Card';
import { useTheme } from '../hooks/useTheme';
import { api } from '../lib/api';
import { t, tArray } from '../lib/i18n';
import { Spacing, BorderRadius, FontSize } from '../constants/theme';
import { Feather } from '@expo/vector-icons';

export function CalendarScreen() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [days, setDays] = useState<any[]>([]);
  const [streak, setStreak] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const loadData = async () => {
    try {
      const response = await api.calendar.month(year, month);
      setDays(response.days);
      setStreak(response.streak);
    } catch (e) {
      console.error('Failed to load calendar:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [year, month]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const prevMonth = () => {
    if (month === 1) {
      setYear(year - 1);
      setMonth(12);
    } else {
      setMonth(month - 1);
    }
  };

  const nextMonth = () => {
    if (month === 12) {
      setYear(year + 1);
      setMonth(1);
    } else {
      setMonth(month + 1);
    }
  };

  const weekdays = tArray('calendar.weekdays');
  const months = tArray('calendar.months');

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + 100 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        <View style={styles.header}>
          <Pressable onPress={prevMonth} style={styles.navButton}>
            <Feather name="chevron-left" size={24} color={colors.text} />
          </Pressable>
          <ThemedText variant="heading">
            {months[month - 1]} {year}
          </ThemedText>
          <Pressable onPress={nextMonth} style={styles.navButton}>
            <Feather name="chevron-right" size={24} color={colors.text} />
          </Pressable>
        </View>

        <Card style={styles.streakCard}>
          <View style={styles.streakContent}>
            <Feather name="zap" size={24} color={colors.warning} />
            <ThemedText style={[styles.streakNumber, { color: colors.warning }]}>
              {streak}
            </ThemedText>
            <ThemedText variant="secondary">{t('home.streak')}</ThemedText>
          </View>
        </Card>

        <Card style={styles.calendarCard}>
          <View style={styles.weekdaysRow}>
            {weekdays.map((day, i) => (
              <View key={i} style={styles.weekdayCell}>
                <ThemedText variant="muted" style={styles.weekdayText}>{day}</ThemedText>
              </View>
            ))}
          </View>

          <View style={styles.daysGrid}>
            {days.map((day, i) => (
              <Pressable
                key={i}
                style={[
                  styles.dayCell,
                  day.isToday && { backgroundColor: colors.primary + '20' },
                ]}
                onPress={() => day.isCurrentMonth && navigation.navigate('CalendarDay', { date: day.date })}
              >
                <ThemedText
                  style={[
                    styles.dayText,
                    !day.isCurrentMonth && { color: colors.textMuted },
                    day.isToday && { color: colors.primary, fontWeight: 'bold' },
                  ]}
                >
                  {day.day}
                </ThemedText>
                {day.status === 'completed' ? (
                  <View style={[styles.statusDot, { backgroundColor: colors.success }]} />
                ) : day.status === 'planned' ? (
                  <View style={[styles.statusDot, { backgroundColor: colors.warning }]} />
                ) : null}
              </Pressable>
            ))}
          </View>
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  navButton: {
    padding: Spacing.sm,
  },
  streakCard: {
    marginBottom: Spacing.lg,
  },
  streakContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  streakNumber: {
    fontSize: FontSize.xxl,
    fontWeight: 'bold',
  },
  calendarCard: {
    padding: Spacing.md,
  },
  weekdaysRow: {
    flexDirection: 'row',
    marginBottom: Spacing.sm,
  },
  weekdayCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.sm,
  },
  weekdayText: {
    fontSize: FontSize.sm,
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.sm,
  },
  dayText: {
    fontSize: FontSize.md,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 2,
  },
});
