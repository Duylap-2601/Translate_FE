import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Film, Mic, Search, Trash2 } from 'lucide-react';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Spinner } from '@/components/ui/spinner';
import {
  deleteMeeting,
  listMeetings,
} from '@/features/meeting-assistant/meetings.api';
import { deleteVideo, listVideos } from '@/features/video-translator/videos.api';
import { useDebounce } from '@/hooks/useDebounce';
import { getLanguageLabel } from '@/lib/languages';
import {
  cn,
  extractErrorMessage,
  formatDateTime,
  formatDurationMs,
  formatFileSize,
} from '@/lib/utils';
import type { MeetingListItem, ProcessingStatus, VideoDetail } from '@/types/api';

type HistoryTab = 'videos' | 'meetings';

export function HistoryPage() {
  const [tab, setTab] = useState<HistoryTab>('videos');
  const [search, setSearch] = useState('');
  const [videoStatus, setVideoStatus] = useState<ProcessingStatus | ''>('');
  const [videos, setVideos] = useState<VideoDetail[]>([]);
  const [meetings, setMeetings] = useState<MeetingListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const debouncedSearch = useDebounce(search, 200).trim().toLowerCase();

  const loadHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      const [videosRes, meetingsRes] = await Promise.all([
        listVideos({
          limit: 50,
          offset: 0,
          status: videoStatus || undefined,
        }),
        listMeetings(),
      ]);
      setVideos(videosRes.items);
      setMeetings(meetingsRes);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load library.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, [videoStatus]);

  const filteredVideos = useMemo(() => {
    if (!debouncedSearch) return videos;
    return videos.filter((v) => v.title.toLowerCase().includes(debouncedSearch));
  }, [videos, debouncedSearch]);

  const filteredMeetings = useMemo(() => {
    if (!debouncedSearch) return meetings;
    return meetings.filter((m) => m.title.toLowerCase().includes(debouncedSearch));
  }, [meetings, debouncedSearch]);

  const handleDeleteVideo = async (videoId: string) => {
    if (!window.confirm('Delete this video and its transcript permanently?')) return;
    setDeletingId(videoId);
    try {
      await deleteVideo(videoId);
      setVideos((prev) => prev.filter((item) => item.id !== videoId));
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not delete video.'));
    } finally {
      setDeletingId(null);
    }
  };

  const handleDeleteMeeting = async (meetingId: string) => {
    if (!window.confirm('Delete this meeting, transcript, and summary permanently?')) {
      return;
    }
    setDeletingId(meetingId);
    try {
      await deleteMeeting(meetingId);
      setMeetings((prev) => prev.filter((item) => item.id !== meetingId));
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not delete meeting.'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Library"
        description="Browse, inspect, or remove saved videos and meeting transcripts."
      />

      {error ? <Alert variant="danger">{error}</Alert> : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex gap-1 rounded-xl bg-[#DFD8C5]/75 p-1">
          <button
            type="button"
            onClick={() => setTab('videos')}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78] cursor-pointer',
              tab === 'videos'
                ? 'bg-[#FAF7ED] text-[#1E1B24] shadow-xs'
                : 'text-[#575163] hover:text-[#1E1B24]',
            )}
          >
            <Film className="h-3.5 w-3.5 text-[#2B7A78]" />
            Videos ({filteredVideos.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('meetings')}
            className={cn(
              'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78] cursor-pointer',
              tab === 'meetings'
                ? 'bg-[#FAF7ED] text-[#1E1B24] shadow-xs'
                : 'text-[#575163] hover:text-[#1E1B24]',
            )}
          >
            <Mic className="h-3.5 w-3.5 text-[#2B7A78]" />
            Meetings ({filteredMeetings.length})
          </button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-[#7B7588]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by title..."
              className="pl-10"
              aria-label="Search history by title"
            />
          </div>
          {tab === 'videos' ? (
            <Select
              value={videoStatus}
              onChange={(e) => setVideoStatus(e.target.value as ProcessingStatus | '')}
              className="w-full sm:w-40"
              aria-label="Filter videos by status"
            >
              <option value="">All statuses</option>
              <option value="QUEUED">Queued</option>
              <option value="PROCESSING">Processing</option>
              <option value="COMPLETED">Done</option>
              <option value="FAILED">Failed</option>
            </Select>
          ) : null}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner label="Loading library..." />
        </div>
      ) : tab === 'videos' ? (
        filteredVideos.length === 0 ? (
          <EmptyState
            icon={Film}
            title="No videos found"
            description="Upload a video in Video Translator to see it listed here."
            action={
              <Link to="/video-translator">
                <Button size="sm">Open Video Translator</Button>
              </Link>
            }
          />
        ) : (
          <div className="studio-card overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#EAE4D4] bg-[#F4F0E4] text-xs font-semibold text-[#575163]">
                  <th className="px-5 py-3">Title</th>
                  <th className="px-4 py-3">Languages</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE4D4]">
                {filteredVideos.map((video) => (
                  <tr key={video.id} className="transition-colors hover:bg-[#F5F1E4]/75">
                    <td className="max-w-xs px-5 py-3.5 font-semibold text-[#1E1B24]">
                      <Link
                        to={`/video-translator/${video.id}`}
                        className="block truncate rounded hover:text-[#21615F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78]"
                      >
                        {video.title}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#575163]">
                      {getLanguageLabel(video.sourceLanguage)} →{' '}
                      {getLanguageLabel(video.targetLanguage)}
                    </td>
                    <td className="font-mono-time px-4 py-3.5 text-xs text-[#1E1B24]">
                      {formatDurationMs(video.durationMs)}
                    </td>
                    <td className="font-mono-time px-4 py-3.5 text-xs text-[#575163]">
                      {formatFileSize(video.fileSize)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={video.status} />
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#575163]">
                      {formatDateTime(video.createdAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link to={`/video-translator/${video.id}`}>
                          <Button variant="outline" size="sm">
                            Open
                          </Button>
                        </Link>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={deletingId === video.id}
                          onClick={() => void handleDeleteVideo(video.id)}
                          aria-label={`Delete ${video.title}`}
                        >
                          <Trash2 className="h-4 w-4 text-[#C94242]" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : filteredMeetings.length === 0 ? (
        <EmptyState
          icon={Mic}
          title="No meetings found"
          description="Create a meeting session in Meeting Assistant to record transcripts and summaries."
          action={
            <Link to="/meeting-assistant">
              <Button size="sm">Open Meeting Assistant</Button>
            </Link>
          }
        />
      ) : (
        <div className="studio-card overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#EAE4D4] bg-[#F4F0E4] text-xs font-semibold text-[#575163]">
                <th className="px-5 py-3">Title</th>
                <th className="px-4 py-3">Languages</th>
                <th className="px-4 py-3">Lines</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE4D4]">
              {filteredMeetings.map((meeting) => (
                <tr key={meeting.id} className="transition-colors hover:bg-[#F5F1E4]/75">
                  <td className="max-w-xs px-5 py-3.5 font-semibold text-[#1E1B24]">
                    <Link
                      to={`/meetings/${meeting.id}`}
                      className="flex items-center gap-2 rounded hover:text-[#21615F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78]"
                    >
                      {meeting.sessionType === 'TAB' ? (
                        <Badge variant="warning">Tab</Badge>
                      ) : null}
                      <span className="truncate">{meeting.title}</span>
                    </Link>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-[#575163]">
                    {getLanguageLabel(meeting.sourceLanguage)} →{' '}
                    {getLanguageLabel(meeting.targetLanguage)}
                  </td>
                  <td className="font-mono-time px-4 py-3.5 text-xs text-[#1E1B24]">
                    {meeting.segmentCount}
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge status={meeting.status} />
                  </td>
                  <td className="px-4 py-3.5 text-xs text-[#575163]">
                    {formatDateTime(meeting.createdAt)}
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Link to={`/meetings/${meeting.id}`}>
                        <Button variant="outline" size="sm">
                          Open
                        </Button>
                      </Link>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={deletingId === meeting.id}
                        onClick={() => void handleDeleteMeeting(meeting.id)}
                        aria-label={`Delete ${meeting.title}`}
                      >
                        <Trash2 className="h-4 w-4 text-[#C94242]" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
