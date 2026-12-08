import { zodResolver } from '@hookform/resolvers/zod';
import { FileVideo, UploadCloud } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { LanguageSelect } from '@/components/shared/LanguageSelect';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Spinner } from '@/components/ui/spinner';
import { getLanguageLabel } from '@/lib/languages';
import { cn, extractErrorMessage, formatDateTime, formatFileSize } from '@/lib/utils';
import { useLocalMediaStore } from '@/stores/local-media.store';
import type { VideoDetail } from '@/types/api';
import { listVideos, getUploadConfig } from './videos.api';
import { uploadVideoWithFallback } from './direct-upload';
import {
  ALLOWED_VIDEO_EXTENSIONS,
  MAX_UPLOAD_SIZE_MB,
  uploadVideoSchema,
  validateMediaFile,
  type UploadVideoFormValues,
} from './videos.schemas';

export function VideoTranslatorPage() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [uploadPercent, setUploadPercent] = useState<number>(0);
  const [uploadSpeed, setUploadSpeed] = useState<number>(0);
  const [maxUploadMb, setMaxUploadMb] = useState<number>(MAX_UPLOAD_SIZE_MB);
  const lastProgressSample = useRef<{ loaded: number; at: number } | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [recentVideos, setRecentVideos] = useState<VideoDetail[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  const registerVideoFile = useLocalMediaStore((state) => state.registerVideoFile);
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<UploadVideoFormValues>({
    resolver: zodResolver(uploadVideoSchema),
    defaultValues: {
      title: '',
      sourceLanguage: 'auto',
      targetLanguage: 'vi',
    },
  });

  useEffect(() => {
    let cancelled = false;
    listVideos({ limit: 8, offset: 0 })
      .then((res) => {
        if (!cancelled) setRecentVideos(res.items);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    getUploadConfig()
      .then((config) => {
        if (!cancelled) setMaxUploadMb(config.maxFileSizeMb);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const pickFile = (file: File | null) => {
    const validationError = validateMediaFile(file, maxUploadMb);
    setFileError(validationError);
    if (validationError || !file) {
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
    if (!getValues('title')?.trim()) {
      const stripped = file.name.replace(/\.[^/.]+$/, '');
      setValue('title', stripped);
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    pickFile(event.target.files?.[0] ?? null);
  };

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setIsDragging(false);
    pickFile(event.dataTransfer.files?.[0] ?? null);
  };

  const handleUploadProgress = (percent: number, loadedBytes: number) => {
    setUploadPercent(percent);

    const now = Date.now();
    const previous = lastProgressSample.current;
    if (previous && now > previous.at && loadedBytes > previous.loaded) {
      const current = ((loadedBytes - previous.loaded) * 1000) / (now - previous.at);
      setUploadSpeed((previousSpeed) =>
        previousSpeed > 0 ? previousSpeed * 0.7 + current * 0.3 : current,
      );
    }
    lastProgressSample.current = { loaded: loadedBytes, at: now };
  };

  const onSubmit = async (values: UploadVideoFormValues) => {
    const validationError = validateMediaFile(selectedFile, maxUploadMb);
    if (validationError || !selectedFile) {
      setFileError(validationError ?? 'Select a media file first.');
      return;
    }

    setServerError(null);
    setUploadPercent(0);
    setUploadSpeed(0);
    lastProgressSample.current = null;
    try {
      const video = await uploadVideoWithFallback({
        file: selectedFile,
        title: values.title,
        sourceLanguage: values.sourceLanguage,
        targetLanguage: values.targetLanguage,
        onProgress: handleUploadProgress,
      });
      registerVideoFile(video.id, selectedFile);
      navigate(`/video-translator/${video.id}`);
    } catch (error) {
      setServerError(extractErrorMessage(error, 'Video upload failed.'));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Video Translator"
        description="Upload video or audio to extract timestamped bilingual subtitles."
      />

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Upload media</CardTitle>
            <CardDescription>
              Accepts {ALLOWED_VIDEO_EXTENSIONS.join(', ')} up to {maxUploadMb} MB.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              {serverError ? <Alert variant="danger">{serverError}</Alert> : null}

              <div>
                <label
                  htmlFor="video-file-input"
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragging(true);
                  }}
                  onDragLeave={() => setIsDragging(false)}
                  onDrop={handleDrop}
                  className={cn(
                    'pixel-inset flex cursor-pointer flex-col items-center justify-center border-2 border-dashed border-[#1E1B24] px-6 py-8 text-center transition-colors',
                    isDragging ? 'bg-[#D5ECEA]' : 'bg-[#E6E2D3] hover:bg-[#D6D0BC]',
                  )}
                >
                  <UploadCloud className="h-8 w-8 text-[#2B7A78]" aria-hidden="true" />
                  {selectedFile ? (
                    <div className="mt-3 space-y-1">
                      <p className="text-sm font-semibold text-[#1E1B24]">
                        {selectedFile.name}
                      </p>
                      <p className="font-mono-time text-xs text-[#575163]">
                        {formatFileSize(selectedFile.size)}
                      </p>
                      <p className="font-pixel text-[11px] text-[#2B7A78]">
                        Click or drop to replace file
                      </p>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-1">
                      <p className="font-pixel text-xs font-bold text-[#1E1B24]">
                        Drop media file here, or browse
                      </p>
                      <p className="text-xs text-[#575163]">
                        Audio tracks are verified with FFmpeg before transcription starts.
                      </p>
                    </div>
                  )}
                  <input
                    id="video-file-input"
                    type="file"
                    accept={ALLOWED_VIDEO_EXTENSIONS.join(',')}
                    onChange={handleFileChange}
                    className="sr-only"
                    disabled={isSubmitting}
                  />
                </label>
                {fileError ? (
                  <p className="mt-1.5 text-xs font-medium text-[#C94242]">{fileError}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="video-title">Title (optional)</Label>
                <Input
                  id="video-title"
                  placeholder="Product demo walkthrough"
                  disabled={isSubmitting}
                  {...register('title')}
                />
                {errors.title ? (
                  <p className="text-xs font-medium text-[#C94242]">
                    {errors.title.message}
                  </p>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <LanguageSelect
                  label="Source language"
                  mode="source"
                  allowAuto
                  disabled={isSubmitting}
                  error={errors.sourceLanguage?.message}
                  {...register('sourceLanguage')}
                />
                <LanguageSelect
                  label="Target language"
                  mode="target"
                  disabled={isSubmitting}
                  error={errors.targetLanguage?.message}
                  {...register('targetLanguage')}
                />
              </div>

              {isSubmitting ? (
                <div className="pixel-box-sm space-y-2 bg-[#D5ECEA] p-3.5">
                  <div className="font-pixel flex items-center justify-between text-[11px] text-[#163D3B]">
                    <span>Uploading media</span>
                    <span className="font-mono-time">
                      {uploadSpeed > 0 ? `${formatFileSize(uploadSpeed)}/s · ` : ''}
                      {uploadPercent}%
                    </span>
                  </div>
                  <Progress value={uploadPercent} />
                </div>
              ) : null}

              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? 'Uploading...' : 'Upload and translate'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Recent jobs</CardTitle>
            <CardDescription>Reopen a recent video translation.</CardDescription>
          </CardHeader>
          <CardContent>
            {loadingList ? (
              <Spinner label="Loading videos..." />
            ) : recentVideos.length === 0 ? (
              <div className="flex flex-col items-start gap-2 py-6">
                <FileVideo className="h-6 w-6 text-[#575163]" />
                <p className="text-sm text-[#575163]">No video jobs yet.</p>
              </div>
            ) : (
              <ul className="divide-y-2 divide-[#1E1B24] border-2 border-[#1E1B24]">
                {recentVideos.map((video) => (
                  <li key={video.id}>
                    <Link
                      to={`/video-translator/${video.id}`}
                      className="block px-3 py-2.5 transition-colors hover:bg-[#EFECE1]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-[#1E1B24]">
                          {video.title}
                        </p>
                        <StatusBadge status={video.status} />
                      </div>
                      <div className="mt-1 flex items-center justify-between text-xs text-[#575163]">
                        <span>
                          {getLanguageLabel(video.sourceLanguage)} to{' '}
                          {getLanguageLabel(video.targetLanguage)}
                        </span>
                        <span>{formatDateTime(video.createdAt)}</span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
