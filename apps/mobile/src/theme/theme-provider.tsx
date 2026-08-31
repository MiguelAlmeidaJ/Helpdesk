import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren
} from 'react';
import { useColorScheme } from 'react-native';
import { palettes } from './tokens';

export type ThemePreference = 'light' | 'dark' | 'system';
type ThemeContextValue = {
  preference: ThemePreference;
  scheme: 'light' | 'dark';
  colors: (typeof palettes)['light'] | (typeof palettes)['dark'];
  ready: boolean;
  setPreference: (value: ThemePreference) => Promise<void>;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const key = 'allterus.theme';

export function ThemeProvider({ children }: PropsWithChildren) {
  const nativeScheme = useColorScheme();
  const [mounted, setMounted] = useState(false);
  const [preference, setValue] = useState<ThemePreference>('system');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setMounted(true);
    AsyncStorage.getItem(key)
      .then((value) => {
        if (value === 'light' || value === 'dark' || value === 'system') setValue(value);
      })
      .finally(() => setReady(true));
  }, []);

  const system = mounted && nativeScheme === 'dark' ? 'dark' : 'light';
  const scheme = preference === 'system' ? system : preference;
  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      scheme,
      colors: palettes[scheme],
      ready,
      setPreference: async (next) => {
        await AsyncStorage.setItem(key, next);
        setValue(next);
      }
    }),
    [preference, ready, scheme]
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}
