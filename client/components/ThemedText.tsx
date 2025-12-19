import { Text, TextProps, StyleSheet } from 'react-native';
import { useTheme } from '../hooks/useTheme';
import { FontSize, FontWeight } from '../constants/theme';

interface ThemedTextProps extends TextProps {
  variant?: 'default' | 'secondary' | 'muted' | 'title' | 'heading' | 'label';
}

export function ThemedText({ style, variant = 'default', ...props }: ThemedTextProps) {
  const { colors } = useTheme();
  
  const variantStyles = {
    default: { color: colors.text, fontSize: FontSize.md },
    secondary: { color: colors.textSecondary, fontSize: FontSize.md },
    muted: { color: colors.textMuted, fontSize: FontSize.sm },
    title: { color: colors.text, fontSize: FontSize.xxxl, fontWeight: FontWeight.bold },
    heading: { color: colors.text, fontSize: FontSize.xl, fontWeight: FontWeight.semibold },
    label: { color: colors.textSecondary, fontSize: FontSize.sm, fontWeight: FontWeight.medium },
  };

  return <Text style={[variantStyles[variant], style]} {...props} />;
}
