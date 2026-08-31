import { Redirect, Stack } from 'expo-router';
import { useAuth } from '@/auth/auth-provider';

export default function AuthLayout() {
  const { user, ready } = useAuth();
  if (ready && user) return <Redirect href="/(app)/(tabs)/dashboard" />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
