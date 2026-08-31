import { useMemo, type PropsWithChildren } from 'react';
import { MD3DarkTheme, MD3LightTheme, PaperProvider, type MD3Theme } from 'react-native-paper';
import { useTheme } from './theme-provider';

export function AllterusPaperProvider({ children }: PropsWithChildren) {
  const { colors, scheme } = useTheme();
  const theme = useMemo<MD3Theme>(() => {
    const base = scheme === 'dark' ? MD3DarkTheme : MD3LightTheme;
    return {
      ...base,
      roundness: 4,
      colors: {
        ...base.colors,
        primary: colors.primary,
        onPrimary: scheme === 'dark' ? '#07110A' : '#FFFFFF',
        primaryContainer: scheme === 'dark' ? '#173A25' : '#DDFBE6',
        onPrimaryContainer: scheme === 'dark' ? '#DDFBE6' : '#0B4B25',
        secondary: colors.brandGreen,
        onSecondary: '#07110A',
        secondaryContainer: scheme === 'dark' ? '#173A25' : '#DDFBE6',
        onSecondaryContainer: scheme === 'dark' ? '#DDFBE6' : '#0B4B25',
        background: colors.page,
        onBackground: colors.text,
        surface: colors.surface,
        onSurface: colors.text,
        surfaceVariant: colors.surfaceAlt,
        onSurfaceVariant: colors.textSecondary,
        outline: colors.border,
        outlineVariant: colors.border,
        error: colors.danger,
        onError: '#FFFFFF',
        elevation: {
          ...base.colors.elevation,
          level0: colors.page,
          level1: colors.surface,
          level2: colors.surfaceElevated,
          level3: colors.surfaceElevated
        }
      }
    };
  }, [colors, scheme]);

  return <PaperProvider theme={theme}>{children}</PaperProvider>;
}
