import {
  ArrowLeft,
  Film,
  RefreshCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/shared/PageHeader';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Spinner } from '@/components/ui/spinner';
import { TranscriptTimeline } from '@/features/transcript/TranscriptTimeline';
import { getLanguageLabel, getSpeechLocale } from '@/lib/languages';
import {
  extractErrorMessage,
  formatDateTime,
  formatDurationMs,
  formatFileSize,
} from '@/lib/utils';
import { useLocalMediaStore } from '@/stores/local-media.store';
import type { VideoDetail } from '@/types/api';
import {
  generateVideoVoice,
  getVideo,
  getVideoVoiceBlob,
} from './videos.api';

export function VideoDetailPage() {
  const { videoId } = useParams<{ videoId: string }>();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastSpokenIdRef = useRef<string | null>(null);

  const [video, setVideo] = useState<VideoDetail | null>(null);
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [requestingVoice, setRequestingVoice] = useState(false);
  const [showSourceSub, setShowSourceSub] = useState(true);

  const localUrl = useLocalMediaStore((state) =>
    videoId ? state.videoUrls[videoId] : undefined,
  );
  const registerVideoFile = useLocalMediaStore((state) => state.registerVideoFile);

  const loadVideo = useCallback(async () => {
    if (!videoId) return;
    try {
      const detail = await getVideo(videoId);
      setVideo(detail);
      setError(null);

      if (detail.voiceStatus === 'COMPLETED' && detail.voiceAudioKey) {
        getVideoVoiceBlob(videoId)
          .then((blob) => {
            setVoiceUrl((prev) => {
              if (prev) URL.revokeObjectURL(prev);
              return URL.createObjectURL(blob);
            });
          })
          .catch(() => {});
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load video details.'));
    } finally {
      setLoading(false);
    }
  }, [videoId]);

  useEffect(() => {
    setLoading(true);
    void loadVideo();
  }, [loadVideo]);

  useEffect(() => {
    if (!video) return;
    const isVideoPending =
      video.status === 'QUEUED' || video.status === 'PROCESSING';
    const isVoicePending =
      video.voiceStatus === 'QUEUED' || video.voiceStatus === 'PROCESSING';

    if (!isVideoPending && !isVoicePending) return;

    const timer = window.setInterval(() => {
      void loadVideo();
    }, 3000);

    return () => window.clearInterval(timer);
  }, [video, loadVideo]);

  const segments = video?.segments ?? [];

  const activeSegment = useMemo(() => {
    if (segments.length === 0) return null;
    return (
      segments.find((seg) => {
        const start = seg.startMs ?? 0;
        const end = seg.endMs ?? start + 4000;
        return currentTimeMs >= start && currentTimeMs <= end;
      }) ?? null
    );
  }, [segments, currentTimeMs]);

  const speakText = useCallback(
    (text: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      if (!text.trim()) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = getSpeechLocale(video?.targetLanguage);
      window.speechSynthesis.speak(utterance);
    },
    [video?.targetLanguage],
  );

  useEffect(() => {
    if (!voiceEnabled) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      lastSpokenIdRef.current = null;
      return;
    }

    if (
      activeSegment &&
      activeSegment.id !== lastSpokenIdRef.current &&
      activeSegment.translatedText
    ) {
      lastSpokenIdRef.current = activeSegment.id;
      speakText(activeSegment.translatedText);
    }
  }, [voiceEnabled, activeSegment, speakText]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      setVoiceUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
    };
  }, []);

  const handleSeek = (startMs: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = startMs / 1000;
      void videoRef.current.play().catch(() => {});
    }
    setCurrentTimeMs(startMs);
  };

  const handleAttachLocalFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file && videoId) {
      registerVideoFile(videoId, file);
    }
  };

  const handleGenerateVoice = async () => {
    if (!videoId) return;
    setRequestingVoice(true);
    try {
      await generateVideoVoice(videoId);
      await loadVideo();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to queue AI voice generation.'));
    } finally {
      setRequestingVoice(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner label="Loading video..." />
      </div>
    );
  }

  if (!video) {
    return (
      <div className="space-y-4">
        <Link
          to="/video-translator"
          className="font-pixel inline-flex items-center gap-1.5 text-xs text-[#2B7A78] underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Video Translator
        </Link>
        <Alert variant="danger">{error ?? 'Video not found.'}</Alert>
      </div>
    );
  }

  const progressGuess =
    video.status === 'QUEUED'
      ? 15
      : video.status === 'PROCESSING'
        ? 60
        : video.status === 'COMPLETED'
          ? 100
          : 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs text-[#575163]">
        <Link
          to="/video-translator"
          className="font-pixel inline-flex items-center gap-1 text-[#2B7A78] underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Video Translator
        </Link>
        <span>/</span>
        <span className="truncate font-semibold text-[#1E1B24]">{video.title}</span>
      </div>

      <PageHeader
        title={video.title}
        actions={
          <>
            <StatusBadge status={video.status} />
            <Button variant="outline" size="sm" onClick={() => void loadVideo()}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </>
        }
      />

      <dl className="pixel-box grid grid-cols-2 divide-y-2 divide-[#1E1B24] sm:grid-cols-4 sm:divide-x-2 sm:divide-y-0">
        <div className="px-4 py-2.5">
          <dt className="font-pixel text-[10px] text-[#575163]">Languages</dt>
          <dd className="mt-1 text-sm font-semibold text-[#1E1B24]">
            {getLanguageLabel(video.sourceLanguage)} to{' '}
            {getLanguageLabel(video.targetLanguage)}
          </dd>
        </div>
        <div className="px-4 py-2.5">
          <dt className="font-pixel text-[10px] text-[#575163]">Duration</dt>
          <dd className="font-mono-time mt-1 text-sm font-semibold text-[#1E1B24]">
            {formatDurationMs(video.durationMs)}
          </dd>
        </div>
        <div className="px-4 py-2.5">
          <dt className="font-pixel text-[10px] text-[#575163]">Size</dt>
          <dd className="font-mono-time mt-1 text-sm font-semibold text-[#1E1B24]">
            {formatFileSize(video.fileSize)}
          </dd>
        </div>
        <div className="px-4 py-2.5">
          <dt className="font-pixel text-[10px] text-[#575163]">Uploaded</dt>
          <dd className="mt-1 text-sm font-semibold text-[#1E1B24]">
            {formatDateTime(video.createdAt)}
          </dd>
        </div>
      </dl>

      {error ? <Alert variant="danger">{error}</Alert> : null}

      {video.status === 'FAILED' ? (
        <Alert variant="danger" title="Processing failed">
          {video.errorMessage || 'An unexpected worker error occurred while processing this video.'}
        </Alert>
      ) : null}

      {video.status === 'QUEUED' || video.status === 'PROCESSING' ? (
        <Card>
          <CardContent className="space-y-3 pt-4">
            <div className="flex items-center justify-between text-sm">
              <Spinner
                label={
                  video.status === 'QUEUED'
                    ? 'Queued for FFmpeg and transcription...'
                    : 'Extracting audio and translating...'
                }
              />
              <span className="font-pixel text-[10px] text-[#575163]">Auto-polling</span>
            </div>
            <Progress value={progressGuess} />
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Card className="overflow-hidden">
            <div className="relative border-b-2 border-[#1E1B24] bg-[#1E1B24]">
              {localUrl ? (
                <>
                  <video
                    ref={videoRef}
                    src={localUrl}
                    controls
                    onTimeUpdate={(e) =>
                      setCurrentTimeMs(Math.round(e.currentTarget.currentTime * 1000))
                    }
                    className="aspect-video w-full bg-black"
                  />
                  {activeSegment ? (
                    <div className="pointer-events-none absolute inset-x-4 bottom-12 flex flex-col items-center text-center">
                      <div className="max-w-xl border-2 border-[#FAF7ED] bg-[#1E1B24]/95 px-4 py-2 text-[#FAF7ED]">
                        {activeSegment.translatedText ? (
                          <p className="text-sm font-semibold sm:text-base">
                            {activeSegment.translatedText}
                          </p>
                        ) : null}
                        {showSourceSub ? (
                          <p className="mt-0.5 text-xs text-[#D6D0BC]">
                            {activeSegment.sourceText}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </>
              ) : (
                <div className="flex aspect-video flex-col items-center justify-center px-6 text-center text-[#D6D0BC]">
                  <Film className="h-9 w-9 text-[#E09F3E]" />
                  <p className="font-pixel mt-3 text-xs font-bold text-[#FAF7ED]">
                    Video tape not loaded in this session
                  </p>
                  <p className="mt-1.5 max-w-md text-xs text-[#D6D0BC]">
                    The bilingual transcript is saved on the server. Pick the original
                    local file if you want synced video playback.
                  </p>
                  <label className="font-pixel pixel-btn mt-4 inline-flex cursor-pointer items-center gap-2 bg-[#2B7A78] px-3.5 py-2 text-xs text-[#FAF7ED] hover:bg-[#21615F]">
                    Attach local file
                    <input
                      type="file"
                      accept="video/*,audio/*"
                      onChange={handleAttachLocalFile}
                      className="sr-only"
                    />
                  </label>
                </div>
              )}
            </div>

            <CardContent className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant={voiceEnabled ? 'primary' : 'outline'}
                  size="sm"
                  disabled={segments.length === 0}
                  onClick={() => setVoiceEnabled((prev) => !prev)}
                >
                  {voiceEnabled ? (
                    <>
                      <Volume2 className="h-4 w-4" />
                      AI voice on
                    </>
                  ) : (
                    <>
                      <VolumeX className="h-4 w-4" />
                      AI voice off
                    </>
                  )}
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowSourceSub((prev) => !prev)}
                >
                  {showSourceSub ? 'Hide original line' : 'Show original line'}
                </Button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {video.voiceStatus ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#575163]">
                    Server TTS:
                    <StatusBadge status={video.voiceStatus} />
                  </span>
                ) : null}
                {video.status === 'COMPLETED' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={
                      requestingVoice ||
                      video.voiceStatus === 'QUEUED' ||
                      video.voiceStatus === 'PROCESSING'
                    }
                    onClick={() => void handleGenerateVoice()}
                  >
                    {requestingVoice
                      ? 'Queueing...'
                      : video.voiceStatus === 'COMPLETED'
                        ? 'Regenerate TTS'
                        : 'Generate server TTS'}
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>

          {voiceUrl ? (
            <Alert variant="info" title="Server AI voice ready">
              <audio
                ref={voiceAudioRef}
                src={voiceUrl}
                controls
                className="mt-2 w-full"
              />
            </Alert>
          ) : video.voiceStatus === 'COMPLETED' ? (
            <Alert variant="info" title="AI voice generated">
              Loading audio...
            </Alert>
          ) : null}
        </div>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Transcript track ({segments.length})</CardTitle>
            <CardDescription>
              Select a timecode to jump in the player, or use the speaker icon to hear a
              line.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TranscriptTimeline
              segments={segments}
              activeSegmentId={activeSegment?.id}
              onSeek={localUrl ? handleSeek : undefined}
              onSpeak={speakText}
              title={video.title}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
