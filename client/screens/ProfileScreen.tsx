import { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedView } from '../components/ThemedView';
import { ThemedText } from '../components/ThemedText';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';
import { api } from '../lib/api';
import { t, getLocale, setLocale, supportedLocales, localeNames, Locale } from '../lib/i18n';
import { Spacing, BorderRadius } from '../constants/theme';
import { Feather } from '@expo/vector-icons';

const SPORTS = ['Running', 'Soccer', 'Basketball', 'Tennis', 'Swimming', 'Cycling', 'Weightlifting', 'CrossFit', 'Volleyball', 'Baseball', 'Other'];

export function ProfileScreen() {
  const { user, logout, updateUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [age, setAge] = useState(user?.age?.toString() || '');
  const [height, setHeight] = useState(user?.height || '');
  const [weight, setWeight] = useState(user?.weight || '');
  const [sport, setSport] = useState(user?.sport || '');
  const [goal, setGoal] = useState(user?.goal || '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [currentLocale, setCurrentLocale] = useState<Locale>(getLocale());
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const handleSave = async () => {
    setSaving(true);
    setSaved(false);
    try {
      await api.user.update({
        name: name || null,
        age: age ? parseInt(age) : null,
        height: height || null,
        weight: weight || null,
        sport: sport || null,
        goal: goal || null,
      });
      updateUser({ name, age: age ? parseInt(age) : undefined, height, weight, sport, goal });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e) {
      console.error('Failed to save profile:', e);
    } finally {
      setSaving(false);
    }
  };

  const handleLocaleChange = (locale: Locale) => {
    setLocale(locale);
    setCurrentLocale(locale);
  };

  const handleLogout = async () => {
    await logout();
  };

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + 100 }]}
      >
        <ThemedText variant="heading">{t('profile.title')}</ThemedText>

        <Card style={styles.card}>
          <ThemedText variant="label">{t('common.language')}</ThemedText>
          <View style={styles.localeButtons}>
            {supportedLocales.map((locale) => (
              <Pressable
                key={locale}
                style={[
                  styles.localeButton,
                  { borderColor: colors.border },
                  currentLocale === locale && { backgroundColor: colors.primary, borderColor: colors.primary },
                ]}
                onPress={() => handleLocaleChange(locale)}
              >
                <ThemedText style={currentLocale === locale && { color: '#fff' }}>
                  {localeNames[locale]}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </Card>

        <Card style={styles.card}>
          <Input
            label={t('profile.email')}
            value={user?.email || ''}
            editable={false}
          />
          <Input
            label={t('profile.name')}
            placeholder={t('profile.namePlaceholder')}
            value={name}
            onChangeText={setName}
          />
          <Input
            label={t('profile.age')}
            value={age}
            onChangeText={setAge}
            keyboardType="numeric"
          />
          <Input
            label={t('profile.height')}
            value={height}
            onChangeText={setHeight}
            keyboardType="numeric"
          />
          <Input
            label={t('profile.weight')}
            value={weight}
            onChangeText={setWeight}
            keyboardType="numeric"
          />
        </Card>

        <Card style={styles.card}>
          <ThemedText variant="label">{t('profile.sport')}</ThemedText>
          <View style={styles.sportsGrid}>
            {SPORTS.map((s) => (
              <Pressable
                key={s}
                style={[
                  styles.sportButton,
                  { borderColor: colors.border },
                  sport === s && { backgroundColor: colors.primary, borderColor: colors.primary },
                ]}
                onPress={() => setSport(s)}
              >
                <ThemedText style={sport === s && { color: '#fff' }}>
                  {t(`sports.${s}`)}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </Card>

        <Card style={styles.card}>
          <Input
            label={t('profile.goal')}
            placeholder={t('profile.goalPlaceholder')}
            value={goal}
            onChangeText={setGoal}
            multiline
            numberOfLines={2}
          />
        </Card>

        <Button
          title={saved ? t('profile.saved') : t('profile.save')}
          onPress={handleSave}
          loading={saving}
          style={styles.saveButton}
        />

        <Button
          title={t('common.logout')}
          variant="ghost"
          onPress={handleLogout}
          style={styles.logoutButton}
        />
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
  card: {
    marginTop: Spacing.lg,
  },
  localeButtons: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  localeButton: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  sportsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  sportButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  saveButton: {
    marginTop: Spacing.xl,
  },
  logoutButton: {
    marginTop: Spacing.md,
  },
});
