import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Coins,
  Film,
  Mic,
  RefreshCw,
} from 'lucide-react';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { listMeetings } from '@/features/meeting-assistant/meetings.api';
import { getMyUsage } from '@/features/settings/usage.api';
import { listVideos } from '@/features/video-translator/videos.api';
import { getLanguageLabel } from '@/lib/languages';
import {
  extractErrorMessage,
  formatCurrencyUsd,
  formatDateTime,
  formatDurationMs,
} from '@/lib/utils';
import type { MeetingListItem, UsageSummary, VideoDetail } from '@/types/api';

export function DashboardPage() {
  const [videos, setVideos] = useState<VideoDetail[]>([]);
  const [videoTotal, setVideoTotal] = useState(0);
  const [meetings, setMeetings] = useState<MeetingListItem[]>([]);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const [videosRes, meetingsRes, usageRes] = await Promise.all([
        listVideos({ limit: 6, offset: 0 }),
        listMeetings(),
        getMyUsage(),
      ]);
      setVideos(videosRes.items);
      setVideoTotal(videosRes.total);
      setMeetings(meetingsRes);
      setUsage(usageRes);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load workspace overview.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
  }, []);

  const activeJobs =
    videos.filter((v) => v.status === 'QUEUED' || v.status === 'PROCESSING').length +
    meetings.filter((m) => m.status === 'RECORDING').length;

  return (
    <div className="space-y-7">
      <PageHeader
        title="Workspace"
        description="Launch a studio tool or review your recent videos and meeting transcripts."
        actions={
          <Button variant="outline" onClick={() => void loadDashboard()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        }
      />

      {error ? <Alert variant="danger">{error}</Alert> : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <Link
          to="/video-translator"
          className="studio-btn group flex items-start justify-between gap-4 rounded-2xl border border-[#2BC4B8]/35 bg-[#D2F5F2]/80 p-6 shadow-[0_14px_28px_-14px_rgba(30,27,36,0.16),inset_0_2px_2px_rgba(255,255,255,0.7)] hover:bg-[#D2F5F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--px-canvas)]"
        >
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#2BC4B8] text-[#1E1B24] shadow-[0_6px_12px_-6px_rgba(30,27,36,0.22),inset_0_2px_2px_rgba(255,255,255,0.6)]">
              <Film className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold tracking-tight text-[#1E1B24]">
                Video Translator
              </h2>
              <p className="max-w-md text-sm leading-relaxed text-[#3E394A]">
                Upload MP4, MOV, or audio tracks for timestamped bilingual subtitles and
                AI voice-over.
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#1E1B24] px-3 py-1.5 text-xs font-semibold text-[#FAF7ED] transition-transform group-hover:translate-x-0.5">
            Open
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </Link>

        <Link
          to="/meeting-assistant"
          className="studio-btn group flex items-start justify-between gap-4 rounded-2xl border border-[#FFD166]/55 bg-[#FFF0CC]/85 p-6 shadow-[0_14px_28px_-14px_rgba(30,27,36,0.16),inset_0_2px_2px_rgba(255,255,255,0.7)] hover:bg-[#FFF0CC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--px-canvas)]"
        >
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FFD166] text-[#1E1B24] shadow-[0_6px_12px_-6px_rgba(30,27,36,0.22),inset_0_2px_2px_rgba(255,255,255,0.6)]">
              <Mic className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold tracking-tight text-[#1E1B24]">
                Meeting Assistant
              </h2>
              <p className="max-w-md text-sm leading-relaxed text-[#3E394A]">
                Capture browser tab audio or microphone input for live captions and a
                post-meeting summary.
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#1E1B24] px-3 py-1.5 text-xs font-semibold text-[#FAF7ED] transition-transform group-hover:translate-x-0.5">
            Open
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </Link>
      </div>

      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="studio-card flex items-center gap-3.5 p-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D2F5F2] text-[#144B48]">
            <Film className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <dt className="text-xs font-medium text-[#575163]">Videos</dt>
            <dd className="text-xl font-bold tracking-tight text-[#1E1B24]">{videoTotal}</dd>
          </div>
        </div>

        <div className="studio-card flex items-center gap-3.5 p-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF0CC] text-[#734A08]">
            <Mic className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <dt className="text-xs font-medium text-[#575163]">Meetings</dt>
            <dd className="text-xl font-bold tracking-tight text-[#1E1B24]">
              {meetings.length}
            </dd>
          </div>
        </div>

        <div className="studio-card flex items-center gap-3.5 p-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E9E2FF] text-[#3C2B73]">
            <Activity className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <dt className="text-xs font-medium text-[#575163]">Active jobs</dt>
            <dd className="text-xl font-bold tracking-tight text-[#2B7A78]">
              {activeJobs}
            </dd>
          </div>
        </div>

        <div className="studio-card flex items-center gap-3.5 p-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFDFD3] text-[#7E2121]">
            <Coins className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <dt className="text-xs font-medium text-[#575163]">AI spend</dt>
            <dd className="font-mono-time text-lg font-bold text-[#1E1B24]">
              {usage ? formatCurrencyUsd(usage.totalCostUsd) : '$0.0000'}
            </dd>
          </div>
        </div>
      </dl>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner label="Loading workspace..." />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="studio-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#EAE4D4] px-5 py-3.5">
              <h2 className="text-sm font-bold tracking-tight text-[#1E1B24]">
                Recent videos
              </h2>
              <Link
                to="/history"
                className="rounded text-xs font-semibold text-[#21615F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78]"
              >
                View all
              </Link>
            </div>
            {videos.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={Film}
                  title="No videos yet"
                  description="Upload a video file to create your first bilingual subtitle track."
                  action={
                    <Link to="/video-translator">
                      <Button size="sm">Upload video</Button>
                    </Link>
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-[#EAE4D4]">
                {videos.slice(0, 5).map((video) => (
                  <li key={video.id}>
                    <Link
                      to={`/video-translator/${video.id}`}
                      className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-[#F3EFE3]/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2B7A78]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#1E1B24]">
                          {video.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#575163]">
                          <span>
                            {getLanguageLabel(video.sourceLanguage)} →{' '}
                            {getLanguageLabel(video.targetLanguage)}
                          </span>
                          <span className="font-mono-time">
                            {formatDurationMs(video.durationMs)}
                          </span>
                        </div>
                      </div>
                      <StatusBadge status={video.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="studio-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#EAE4D4] px-5 py-3.5">
              <h2 className="text-sm font-bold tracking-tight text-[#1E1B24]">
                Recent meetings
              </h2>
              <Link
                to="/history"
                className="rounded text-xs font-semibold text-[#21615F] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78]"
              >
                View all
              </Link>
            </div>
            {meetings.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={Mic}
                  title="No meetings yet"
                  description="Open a meeting room to stream audio and save live transcripts."
                  action={
                    <Link to="/meeting-assistant">
                      <Button size="sm">Create meeting</Button>
                    </Link>
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-[#EAE4D4]">
                {meetings.slice(0, 5).map((meeting) => (
                  <li key={meeting.id}>
                    <Link
                      to={`/meetings/${meeting.id}`}
                      className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-[#F3EFE3]/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2B7A78]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          {meeting.sessionType === 'TAB' ? (
                            <Badge variant="warning">Tab</Badge>
                          ) : null}
                          <p className="truncate text-sm font-semibold text-[#1E1B24]">
                            {meeting.title}
                          </p>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#575163]">
                          <span>
                            {getLanguageLabel(meeting.sourceLanguage)} →{' '}
                            {getLanguageLabel(meeting.targetLanguage)}
                          </span>
                          <span>{meeting.segmentCount} lines</span>
                          <span>{formatDateTime(meeting.createdAt)}</span>
                        </div>
                      </div>
                      <StatusBadge status={meeting.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
