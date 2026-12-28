import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useCallback } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { createRepo } from '../data/repo.ts';
import { CloudProvider } from '../data/cloud.tsx';
import { Reminders } from '../data/reminder.tsx';
import { StoreProvider } from '../data/store.tsx';
import { C, ToastBar } from '../ui/kit.tsx';

// Kept outside the component: a new function on every render would make the provider reopen the database.
const prepare = (db: SQLiteDatabase) => createRepo(db, () => '').migrate();

void SplashScreen.preventAutoHideAsync();

export default function Root() {
  const [loaded, failed] = useFonts({ Fraunces_600SemiBold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold });
  const ready = useCallback(() => { void SplashScreen.hideAsync(); }, []);
  if (!loaded && !failed) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style="dark" />
      <SQLiteProvider databaseName="seekfit.db" onInit={prepare}>
        <StoreProvider onReady={ready}>
          <CloudProvider>
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }} />
            <ToastBar />
            <Reminders />
          </CloudProvider>
        </StoreProvider>
      </SQLiteProvider>
    </GestureHandlerRootView>
  );
}
