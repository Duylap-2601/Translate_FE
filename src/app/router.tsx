import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { ProtectedRoute, PublicOnlyRoute } from '@/components/layout/AuthGuards';
import { ExtensionAuthPage } from '@/features/auth/ExtensionAuthPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { HistoryPage } from '@/features/history/HistoryPage';
import { LandingPage } from '@/features/landing/LandingPage';
import { MeetingAssistantPage } from '@/features/meeting-assistant/MeetingAssistantPage';
import { MeetingDetailPage } from '@/features/meeting-assistant/MeetingDetailPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { VideoDetailPage } from '@/features/video-translator/VideoDetailPage';
import { VideoTranslatorPage } from '@/features/video-translator/VideoTranslatorPage';

export function AppRouter() {
  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      <Route path="/extension-auth" element={<ExtensionAuthPage />} />

      <Route path="/welcome" element={<LandingPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/video-translator" element={<VideoTranslatorPage />} />
          <Route path="/video-translator/:videoId" element={<VideoDetailPage />} />
          <Route path="/meeting-assistant" element={<MeetingAssistantPage />} />
          <Route path="/meetings/:meetingId" element={<MeetingDetailPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Route>

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
