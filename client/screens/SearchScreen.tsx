import { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Linking } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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

export function SearchScreen() {
  const [bodyParts, setBodyParts] = useState<any>({});
  const [selectedPart, setSelectedPart] = useState<string | null>(null);
  const [aiQuery, setAiQuery] = useState('');
  const [aiResult, setAiResult] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    loadLibrary();
  }, []);

  const loadLibrary = async () => {
    try {
      const response = await api.search.library();
      setBodyParts(response.bodyParts || {});
    } catch (e) {
      console.error('Failed to load library:', e);
    }
  };

  const handleAiSearch = async () => {
    if (!aiQuery.trim()) return;
    
    setAiLoading(true);
    setAiResult(null);
    try {
      const response = await api.search.ai(aiQuery);
      setAiResult(response.result);
    } catch (e) {
      console.error('AI search failed:', e);
      setAiResult('Failed to get AI response. Please try again.');
    } finally {
      setAiLoading(false);
    }
  };

  const openVideo = (url: string) => {
    Linking.openURL(url);
  };

  const selectedData = selectedPart ? bodyParts[selectedPart] : null;

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + Spacing.xl, paddingBottom: insets.bottom + 100 }]}
      >
        <ThemedText variant="heading">{t('search.title')}</ThemedText>

        <Card style={styles.card}>
          <ThemedText variant="label">{t('search.aiSearch')}</ThemedText>
          <View style={styles.aiSearch}>
            <Input
              placeholder={t('search.aiPlaceholder')}
              value={aiQuery}
              onChangeText={setAiQuery}
              style={styles.aiInput}
            />
            <Button
              title={t('search.askAI')}
              onPress={handleAiSearch}
              loading={aiLoading}
              size="sm"
            />
          </View>
          {aiResult ? (
            <View style={styles.aiResult}>
              <ThemedText>{aiResult}</ThemedText>
            </View>
          ) : null}
        </Card>

        <Card style={styles.card}>
          <ThemedText variant="label">{t('search.categories')}</ThemedText>
          <View style={styles.categoriesGrid}>
            {Object.keys(bodyParts).map((part) => (
              <Pressable
                key={part}
                style={[
                  styles.categoryButton,
                  { borderColor: colors.border },
                  selectedPart === part && { backgroundColor: colors.primary, borderColor: colors.primary },
                ]}
                onPress={() => setSelectedPart(selectedPart === part ? null : part)}
              >
                <ThemedText style={selectedPart === part && { color: '#fff' }}>
                  {t(`bodyParts.${part}`) || part}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </Card>

        {selectedData ? (
          <>
            <Card style={styles.card}>
              <ThemedText variant="label">{t('search.exercises')}</ThemedText>
              {selectedData.exercises?.map((exercise: any, i: number) => (
                <View key={i} style={styles.exerciseItem}>
                  <ThemedText>{exercise.name}</ThemedText>
                  <ThemedText variant="muted">{exercise.description}</ThemedText>
                </View>
              ))}
            </Card>

            {selectedData.videos?.length > 0 ? (
              <Card style={styles.card}>
                <ThemedText variant="label">{t('search.videos')}</ThemedText>
                {selectedData.videos.map((video: any, i: number) => (
                  <Pressable
                    key={i}
                    style={styles.videoItem}
                    onPress={() => openVideo(video.url)}
                  >
                    <Feather name="play-circle" size={20} color={colors.primary} />
                    <ThemedText style={styles.videoText}>{video.title}</ThemedText>
                  </Pressable>
                ))}
              </Card>
            ) : null}

            {selectedData.nutritionKeywords?.length > 0 ? (
              <Card style={styles.card}>
                <ThemedText variant="label">{t('search.nutrition')}</ThemedText>
                <View style={styles.keywordsRow}>
                  {selectedData.nutritionKeywords.map((keyword: string, i: number) => (
                    <View key={i} style={[styles.keyword, { backgroundColor: colors.surfaceElevated }]}>
                      <ThemedText variant="muted">{keyword}</ThemedText>
                    </View>
                  ))}
                </View>
              </Card>
            ) : null}
          </>
        ) : null}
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
  aiSearch: {
    marginTop: Spacing.md,
  },
  aiInput: {
    marginBottom: Spacing.sm,
  },
  aiResult: {
    marginTop: Spacing.md,
    padding: Spacing.md,
    backgroundColor: 'rgba(0,0,0,0.05)',
    borderRadius: BorderRadius.sm,
  },
  categoriesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  categoryButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
  },
  exerciseItem: {
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.1)',
  },
  videoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
  },
  videoText: {
    flex: 1,
  },
  keywordsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  keyword: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
  },
});
