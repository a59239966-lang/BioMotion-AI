import { View, ViewProps, StyleSheet } from 'react-native';
import { useTheme } from '../hooks/useTheme';

interface ThemedViewProps extends ViewProps {
  variant?: 'background' | 'surface' | 'elevated';
}

export function ThemedView({ style, variant = 'background', ...props }: ThemedViewProps) {
  const { colors } = useTheme();
  
  const backgroundColor = 
    variant === 'surface' ? colors.surface :
    variant === 'elevated' ? colors.surfaceElevated :
    colors.background;

  return <View style={[{ backgroundColor }, style]} {...props} />;
}
