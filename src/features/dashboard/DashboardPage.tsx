import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Film, Mic, RefreshCw } from 'lucide-react';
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
    <div className="space-y-6">
      <PageHeader
        title="Workspace"
        description="Pick a studio tool or inspect recent video and meeting saves."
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
          className="pixel-btn flex items-start justify-between gap-4 bg-[#FAF7ED] p-5 hover:bg-[#D5ECEA]"
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Film className="h-4 w-4 text-[#2B7A78]" />
              <span className="font-pixel text-sm font-bold text-[#1E1B24]">
                Video Translator
              </span>
            </div>
            <p className="max-w-md text-sm text-[#575163]">
              Upload MP4, MOV, or audio tracks for timestamped bilingual captions and
              speech.
            </p>
          </div>
          <span className="font-pixel shrink-0 border-2 border-[#1E1B24] bg-[#2B7A78] px-2.5 py-1 text-[10px] text-[#FAF7ED]">
            Start
          </span>
        </Link>

        <Link
          to="/meeting-assistant"
          className="pixel-btn flex items-start justify-between gap-4 bg-[#FAF7ED] p-5 hover:bg-[#F8E2B4]"
        >
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Mic className="h-4 w-4 text-[#2B7A78]" />
              <span className="font-pixel text-sm font-bold text-[#1E1B24]">
                Meeting Assistant
              </span>
            </div>
            <p className="max-w-md text-sm text-[#575163]">
              Capture browser tab audio or microphone input for live captions and a
              summary.
            </p>
          </div>
          <span className="font-pixel shrink-0 border-2 border-[#1E1B24] bg-[#E09F3E] px-2.5 py-1 text-[10px] text-[#1E1B24]">
            Start
          </span>
        </Link>
      </div>

      <dl className="pixel-box grid grid-cols-2 divide-y-2 divide-[#1E1B24] sm:grid-cols-4 sm:divide-x-2 sm:divide-y-0">
        <div className="px-4 py-3">
          <dt className="font-pixel text-[11px] text-[#575163]">Videos</dt>
          <dd className="font-pixel mt-1 text-xl font-bold text-[#1E1B24]">{videoTotal}</dd>
        </div>
        <div className="px-4 py-3">
          <dt className="font-pixel text-[11px] text-[#575163]">Meetings</dt>
          <dd className="font-pixel mt-1 text-xl font-bold text-[#1E1B24]">
            {meetings.length}
          </dd>
        </div>
        <div className="px-4 py-3">
          <dt className="font-pixel text-[11px] text-[#575163]">Active</dt>
          <dd className="font-pixel mt-1 text-xl font-bold text-[#2B7A78]">
            {activeJobs}
          </dd>
        </div>
        <div className="px-4 py-3">
          <dt className="font-pixel text-[11px] text-[#575163]">AI Spend</dt>
          <dd className="font-mono-time mt-1 text-lg font-semibold text-[#1E1B24]">
            {usage ? formatCurrencyUsd(usage.totalCostUsd) : '$0.0000'}
          </dd>
        </div>
      </dl>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner label="Loading saves..." />
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="pixel-box">
            <div className="flex items-center justify-between border-b-2 border-[#1E1B24] bg-[#D6D0BC] px-4 py-2.5">
              <h2 className="font-pixel text-xs font-bold text-[#1E1B24]">
                Recent videos
              </h2>
              <Link
                to="/history"
                className="font-pixel text-[11px] text-[#2B7A78] underline"
              >
                All files
              </Link>
            </div>
            {videos.length === 0 ? (
              <div className="p-4">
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
              <ul className="divide-y-2 divide-[#1E1B24]">
                {videos.slice(0, 5).map((video) => (
                  <li key={video.id}>
                    <Link
                      to={`/video-translator/${video.id}`}
                      className="flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-[#EFECE1]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#1E1B24]">
                          {video.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#575163]">
                          <span>
                            {getLanguageLabel(video.sourceLanguage)} to{' '}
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

          <section className="pixel-box">
            <div className="flex items-center justify-between border-b-2 border-[#1E1B24] bg-[#D6D0BC] px-4 py-2.5">
              <h2 className="font-pixel text-xs font-bold text-[#1E1B24]">
                Recent meetings
              </h2>
              <Link
                to="/history"
                className="font-pixel text-[11px] text-[#2B7A78] underline"
              >
                All files
              </Link>
            </div>
            {meetings.length === 0 ? (
              <div className="p-4">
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
              <ul className="divide-y-2 divide-[#1E1B24]">
                {meetings.slice(0, 5).map((meeting) => (
                  <li key={meeting.id}>
                    <Link
                      to={`/meetings/${meeting.id}`}
                      className="flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-[#EFECE1]"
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
                            {getLanguageLabel(meeting.sourceLanguage)} to{' '}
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
