import React, { useEffect } from 'react';
import { Platform, View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { TabProvider } from './context/TabContext';
import { ExercisesProvider } from './context/ExercisesContext';
import { WorkoutProvider } from './context/WorkoutContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import TabNavigator from './navigation/TabNavigator';
import AuthScreen from './screens/AuthScreen';
import { COLORS } from './data/theme';

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: COLORS.background,
    card: COLORS.card,
    primary: COLORS.orange,
    border: COLORS.border,
  },
};

function Splash() {
  const { t } = useLanguage();
  const { user } = useAuth();
  return (
    <View style={styles.splash}>
      <ActivityIndicator color={COLORS.orange} size="large" />
      {!!user && <Text style={styles.splashText}>{t.syncingData}</Text>}
    </View>
  );
}

// Decide qué mostrar según la sesión. Los contextos de datos se montan con
// `key={dataKey}`: al iniciar o cerrar sesión se vuelven a leer los datos del
// usuario correspondiente.
function AuthGate() {
  const { status, dataKey } = useAuth();
  if (status === 'loading') return <Splash />;
  if (status === 'signedOut') return <AuthScreen gate />;
  return (
    <ExercisesProvider key={`ex-${dataKey}`}>
      <WorkoutProvider key={`wk-${dataKey}`}>
        <TabProvider>
          <NavigationContainer key={`nav-${dataKey}`} theme={navTheme} documentTitle={{ formatter: () => 'GymApp' }}>
            <TabNavigator />
          </NavigationContainer>
        </TabProvider>
      </WorkoutProvider>
    </ExercisesProvider>
  );
}

export default function App() {
  // En la web, pide al navegador que no borre el almacenamiento local de la
  // app (rutinas, historial, ejercicios propios y entreno en curso).
  useEffect(() => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.storage?.persist) {
      navigator.storage.persist().catch(() => {});
    }
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" backgroundColor={COLORS.background} />
      <LanguageProvider>
        <AuthProvider>
          <AuthGate />
        </AuthProvider>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: { flex: 1, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center', gap: 14 },
  splashText: { color: COLORS.textSecondary, fontSize: 14 },
});
