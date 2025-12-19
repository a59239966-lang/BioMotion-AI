import { useState } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ThemedView } from '../components/ThemedView';
import { ThemedText } from '../components/ThemedText';
import { Input } from '../components/Input';
import { Button } from '../components/Button';
import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';
import { t } from '../lib/i18n';
import { Spacing } from '../constants/theme';

export function LoginScreen() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { login } = useAuth();

  const handleLogin = async () => {
    if (!email || !email.includes('@')) {
      setError('Please enter a valid email address');
      return;
    }

    setLoading(true);
    setError('');

    try {
      await login(email);
    } catch (e: any) {
      setError(e.message || 'Login failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ThemedView style={[styles.container, { paddingTop: insets.top + Spacing.xxxl }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.content}
      >
        <View style={styles.header}>
          <ThemedText variant="title" style={styles.title}>
            {t('common.appName')}
          </ThemedText>
          <ThemedText variant="muted" style={styles.disclaimer}>
            {t('common.disclaimer')}
          </ThemedText>
        </View>

        <View style={styles.form}>
          <Input
            label={t('login.title')}
            placeholder={t('login.placeholder')}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            error={error}
          />
          <ThemedText variant="muted" style={styles.hint}>
            {t('login.hint')}
          </ThemedText>
          <Button
            title={t('login.submit')}
            onPress={handleLogin}
            loading={loading}
            style={styles.button}
          />
        </View>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
    padding: Spacing.xl,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: Spacing.xxxl,
  },
  title: {
    marginBottom: Spacing.md,
  },
  disclaimer: {
    textAlign: 'center',
    paddingHorizontal: Spacing.xl,
  },
  form: {
    width: '100%',
  },
  hint: {
    marginTop: -Spacing.sm,
    marginBottom: Spacing.lg,
  },
  button: {
    marginTop: Spacing.md,
  },
});
