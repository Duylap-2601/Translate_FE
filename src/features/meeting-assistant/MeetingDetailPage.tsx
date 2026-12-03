import {
  ArrowLeft,
  Mic,
  MonitorSpeaker,
  Radio,
  Square,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Spinner } from '@/components/ui/spinner';
import { MeetingSummaryPanel } from '@/features/summaries/MeetingSummaryPanel';
import { TranscriptTimeline } from '@/features/transcript/TranscriptTimeline';
import { getLanguageLabel, getSpeechLocale } from '@/lib/languages';
import { cn, extractErrorMessage, formatDateTime } from '@/lib/utils';
import type { MeetingDetail, MeetingStatus, TranscriptSegment } from '@/types/api';
import { getMeeting, getMeetingSummary, startMeeting, stopMeeting } from './meetings.api';
import { type AudioCaptureSource, useAudioCapture } from './useAudioCapture';
import { useMeetingSocket } from './useMeetingSocket';

export function MeetingDetailPage() {
  const { meetingId } = useParams<{ meetingId: string }>();
  const [meeting, setMeeting] = useState<MeetingDetail | null>(null);
  const [selectedSource, setSelectedSource] = useState<AudioCaptureSource>('tab');
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ttsEnabled, setTtsEnabled] = useState(false);

  const loadMeeting = useCallback(async () => {
    if (!meetingId) return;
    try {
      const detail = await getMeeting(meetingId);
      setMeeting(detail);
      setError(null);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load meeting session.'));
    } finally {
      setLoading(false);
    }
  }, [meetingId]);

  useEffect(() => {
    setLoading(true);
    void loadMeeting();
  }, [loadMeeting]);

  const speakTranslation = useCallback(
    (text: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      if (!text.trim()) return;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = getSpeechLocale(meeting?.targetLanguage);
      window.speechSynthesis.speak(utterance);
    },
    [meeting?.targetLanguage],
  );

  const handleFinalSegment = useCallback(
    (segment: TranscriptSegment) => {
      setMeeting((prev) => {
        if (!prev) return prev;
        if (prev.segments.some((s) => s.id === segment.id)) {
          return prev;
        }
        return {
          ...prev,
          segments: [...prev.segments, segment].sort(
            (a, b) => (a.startMs ?? 0) - (b.startMs ?? 0),
          ),
        };
      });

      if (ttsEnabled && segment.translatedText) {
        speakTranslation(segment.translatedText);
      }
    },
    [ttsEnabled, speakTranslation],
  );

  const handleStatusChange = useCallback((status: MeetingStatus) => {
    setMeeting((prev) => (prev ? { ...prev, status } : prev));
  }, []);

  const {
    connected,
    joined,
    streamMode,
    isTranscribingPartial,
    livePartials,
    socketError,
    startStream,
    stopStream,
    sendPcmChunk,
    sendAudioChunk,
  } = useMeetingSocket({
    meetingId,
    onFinalSegment: handleFinalSegment,
    onStatusChange: handleStatusChange,
  });

  const {
    isCapturing,
    captureError,
    startCapture,
    stopCapture,
  } = useAudioCapture({
    chunkDurationMs: 3000,
    onPcmChunk: (pcm) => {
      sendPcmChunk(pcm);
    },
    onChunk: (chunk) => {
      sendAudioChunk(chunk);
    },
  });

  useEffect(() => {
    if (
      !meetingId ||
      !meeting ||
      meeting.status !== 'COMPLETED' ||
      meeting.summary ||
      meeting.segments.length === 0
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      getMeetingSummary(meetingId)
        .then((summary) => {
          if (summary) {
            setMeeting((prev) => (prev ? { ...prev, summary } : prev));
          }
        })
        .catch(() => {});
    }, 3500);

    return () => window.clearInterval(timer);
  }, [meetingId, meeting]);

  const handleStartSession = async () => {
    if (!meetingId) return;
    setError(null);
    setActionBusy(true);
    try {
      const negotiatedMode = await startStream(0);
      const captured = await startCapture(selectedSource, negotiatedMode);
      if (!captured) {
        stopStream();
        setActionBusy(false);
        return;
      }
      const updated = await startMeeting(meetingId);
      setMeeting((prev) => (prev ? { ...prev, ...updated } : prev));
    } catch (err) {
      stopCapture();
      stopStream();
      setError(extractErrorMessage(err, 'Unable to start meeting session.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleStopSession = async () => {
    if (!meetingId) return;
    setActionBusy(true);
    setError(null);
    try {
      stopCapture();
      stopStream();
      const updated = await stopMeeting(meetingId);
      setMeeting((prev) => (prev ? { ...prev, ...updated } : prev));
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to stop meeting session.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleRefreshSummary = async () => {
    if (!meetingId) return;
    const summary = await getMeetingSummary(meetingId).catch(() => null);
    if (summary) {
      setMeeting((prev) => (prev ? { ...prev, summary } : prev));
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner label="Opening room..." />
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="space-y-4">
        <Link
          to="/meeting-assistant"
          className="font-pixel inline-flex items-center gap-1.5 text-xs text-[#2B7A78] underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Meeting Assistant
        </Link>
        <Alert variant="danger">{error ?? 'Meeting not found.'}</Alert>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs text-[#575163]">
        <Link
          to="/meeting-assistant"
          className="font-pixel inline-flex items-center gap-1 text-[#2B7A78] underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Meeting Assistant
        </Link>
        <span>/</span>
        <span className="truncate font-semibold text-[#1E1B24]">{meeting.title}</span>
      </div>

      <PageHeader
        title={meeting.title}
        description={`Translating ${getLanguageLabel(meeting.sourceLanguage)} to ${getLanguageLabel(meeting.targetLanguage)}, created ${formatDateTime(meeting.createdAt)}.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {meeting.sessionType === 'TAB' ? <Badge variant="warning">Tab</Badge> : null}
            {streamMode === 'deepgram' ? (
              <Badge variant="info">Deepgram PCM Stream</Badge>
            ) : streamMode === 'chunk' ? (
              <Badge variant="outline">Chunk Mode</Badge>
            ) : null}
            <StatusBadge status={meeting.status} />
            <Badge variant={connected && joined ? 'success' : 'warning'}>
              {connected && joined ? (
                <>
                  <Wifi className="h-3 w-3" />
                  Connected
                </>
              ) : (
                <>
                  <WifiOff className="h-3 w-3" />
                  Connecting...
                </>
              )}
            </Badge>
          </div>
        }
      />

      {meeting.sourceUrl && /^https?:\/\//i.test(meeting.sourceUrl) ? (
        <div className="pixel-box-sm flex flex-wrap items-center justify-between gap-2 bg-[#FAF7ED] px-3.5 py-2 text-xs">
          <span className="font-pixel text-[10px] text-[#575163]">SOURCE TAB URL</span>
          <a
            href={meeting.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="truncate font-medium text-[#2B7A78] underline"
          >
            {meeting.sourceUrl}
          </a>
        </div>
      ) : null}

      {isCapturing ? (
        <Alert variant="danger" title="Audio capture active">
          Capturing audio from your{' '}
          <strong>
            {selectedSource === 'tab' ? 'shared browser tab' : 'microphone'}
          </strong>{' '}
          and streaming chunks for live captions. Click <strong>Stop session</strong>{' '}
          when finished.
        </Alert>
      ) : null}

      {error ? <Alert variant="danger">{error}</Alert> : null}
      {captureError ? <Alert variant="warning">{captureError}</Alert> : null}
      {socketError ? <Alert variant="danger">{socketError}</Alert> : null}

      <Card>
        <CardHeader>
          <CardTitle>Capture console</CardTitle>
          <CardDescription>
            Pick an audio input supported by your browser, then start capturing.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={isCapturing}
              onClick={() => setSelectedSource('tab')}
              className={cn(
                'flex items-start gap-3 border-2 border-[#1E1B24] p-3.5 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60',
                selectedSource === 'tab'
                  ? 'bg-[#D5ECEA] shadow-[3px_3px_0_0_#1E1B24]'
                  : 'bg-[#FAF7ED] hover:bg-[#EFECE1]',
              )}
            >
              <MonitorSpeaker className="mt-0.5 h-5 w-5 shrink-0 text-[#2B7A78]" />
              <div>
                <p className="font-pixel text-xs font-bold text-[#1E1B24]">
                  Browser tab audio (getDisplayMedia)
                </p>
                <p className="mt-1 text-xs text-[#575163]">
                  Select a meeting tab and enable &ldquo;Also share tab audio&rdquo;.
                </p>
              </div>
            </button>

            <button
              type="button"
              disabled={isCapturing}
              onClick={() => setSelectedSource('mic')}
              className={cn(
                'flex items-start gap-3 border-2 border-[#1E1B24] p-3.5 text-left transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60',
                selectedSource === 'mic'
                  ? 'bg-[#D5ECEA] shadow-[3px_3px_0_0_#1E1B24]'
                  : 'bg-[#FAF7ED] hover:bg-[#EFECE1]',
              )}
            >
              <Mic className="mt-0.5 h-5 w-5 shrink-0 text-[#2B7A78]" />
              <div>
                <p className="font-pixel text-xs font-bold text-[#1E1B24]">
                  Microphone (getUserMedia)
                </p>
                <p className="mt-1 text-xs text-[#575163]">
                  Record live speech directly from your local microphone input.
                </p>
              </div>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              {!isCapturing ? (
                <Button
                  onClick={() => void handleStartSession()}
                  disabled={actionBusy || !connected}
                >
                  <Radio className="h-4 w-4" />
                  {actionBusy ? 'Starting...' : 'Start capturing'}
                </Button>
              ) : (
                <Button
                  variant="danger"
                  onClick={() => void handleStopSession()}
                  disabled={actionBusy}
                >
                  <Square className="h-4 w-4" />
                  {actionBusy ? 'Stopping...' : 'Stop session'}
                </Button>
              )}

              <Button
                variant={ttsEnabled ? 'secondary' : 'outline'}
                size="md"
                onClick={() => setTtsEnabled((prev) => !prev)}
              >
                {ttsEnabled ? (
                  <>
                    <Volume2 className="h-4 w-4" />
                    Spoken translation on
                  </>
                ) : (
                  <>
                    <VolumeX className="h-4 w-4" />
                    Spoken translation off
                  </>
                )}
              </Button>
            </div>

            {isTranscribingPartial ? (
              <Spinner label="Processing audio chunk..." />
            ) : null}
          </div>

          {ttsEnabled ? (
            <Alert variant="warning">
              Wear headphones when spoken translation is active so translated audio does
              not loop back into your microphone.
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>Live transcript ({meeting.segments.length})</CardTitle>
            <CardDescription>
              Finalized segments are saved and streamed to this room.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isCapturing || livePartials.length > 0 ? (
              <div className="mb-3 border-2 border-dashed border-[#2B7A78] bg-[#D5ECEA] px-3 py-2.5">
                <p className="font-pixel mb-1 flex items-center gap-2 text-[10px] font-bold text-[#174E4C]">
                  <Radio className="h-3 w-3 animate-pulse" />
                  LIVE CAPTIONING
                </p>
                {livePartials.length === 0 ? (
                  <p className="text-xs text-[#3E394A]">Listening for speech...</p>
                ) : (
                  <ul className="space-y-1.5">
                    {livePartials.flatMap((partial) =>
                      partial.segments && partial.segments.length > 0
                        ? partial.segments.map((seg, idx) => (
                            <li
                              key={`${partial.chunkId}-${idx}`}
                              className="text-sm leading-relaxed text-[#1E1B24]"
                            >
                              {seg.sourceText}
                              <span className="ml-1 text-[10px] text-[#575163]">
                                (translating…)
                              </span>
                            </li>
                          ))
                        : [
                            <li
                              key={partial.chunkId}
                              className="space-y-0.5 text-sm leading-relaxed text-[#1E1B24]"
                            >
                              {partial.translatedText ? (
                                <p className="font-semibold text-[#174E4C]">
                                  {partial.translatedText}
                                </p>
                              ) : null}
                              <p className="text-xs text-[#3E394A]">
                                {partial.sourceText}
                                {!partial.translatedText ? (
                                  <span className="ml-1 text-[10px] text-[#575163]">
                                    (listening…)
                                  </span>
                                ) : null}
                              </p>
                            </li>,
                          ],
                    )}
                  </ul>
                )}
              </div>
            ) : null}
            <TranscriptTimeline
              segments={meeting.segments}
              onSpeak={speakTranslation}
              title={meeting.title}
            />
          </CardContent>
        </Card>

        <div className="lg:col-span-5">
          <MeetingSummaryPanel
            summary={meeting.summary}
            meetingStatus={meeting.status}
            hasSegments={meeting.segments.length > 0}
            onRefresh={() => void handleRefreshSummary()}
          />
        </div>
      </div>
    </div>
  );
}
