import { DarkTheme, ThemeProvider } from '@react-navigation/native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { AppDataProvider } from '@/hooks/useAppData';
import { AgentHeartbeat } from '@/hooks/useAgentHeartbeat';
import { OfflineBanner } from '@/components/OfflineBanner';

/**
 * Root layout: stack điều hướng toàn app + AppDataProvider (auth, topics)
 * + AgentHeartbeat (giữ lastSeen agent trực tuyến cập nhật).
 */
export default function RootLayout() {
  return (
    <AppDataProvider>
      <ThemeProvider value={DarkTheme}>
        <AgentHeartbeat />
        <StatusBar style="light" />
        <OfflineBanner />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: '#0F1114' },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen name="index" />
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="call/[topicId]" />
          <Stack.Screen name="group/[roomId]" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="agent-wait/[callId]" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="agent-call/[callId]" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="choose-agent" />
          <Stack.Screen name="(agent)" options={{ animation: 'fade' }} />
          <Stack.Screen name="history" />
          <Stack.Screen name="saved-quotes" />
          <Stack.Screen name="silent-companion" />
          <Stack.Screen name="admin-dashboard" />
          <Stack.Screen name="safe-screen" options={{ animation: 'fade' }} />
          <Stack.Screen name="profile" />
          <Stack.Screen name="update" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="auth/login" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="auth/register" options={{ animation: 'slide_from_bottom' }} />
        </Stack>
      </ThemeProvider>
    </AppDataProvider>
  );
}