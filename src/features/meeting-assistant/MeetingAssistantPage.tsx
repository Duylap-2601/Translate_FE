import { zodResolver } from '@hookform/resolvers/zod';
import { Globe, Mic, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { LanguageSelect } from '@/components/shared/LanguageSelect';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { getLanguageLabel } from '@/lib/languages';
import { cn, extractErrorMessage, formatDateTime } from '@/lib/utils';
import type { MeetingListItem } from '@/types/api';
import { createMeeting, createTabSession, listMeetings } from './meetings.api';
import {
  createMeetingSchema,
  type CreateMeetingFormValues,
} from './meetings.schemas';

export function MeetingAssistantPage() {
  const [meetings, setMeetings] = useState<MeetingListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [serverError, setServerError] = useState<string | null>(null);
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateMeetingFormValues>({
    resolver: zodResolver(createMeetingSchema),
    defaultValues: {
      sessionType: 'MEETING',
      title: '',
      sourceUrl: '',
      sourceLanguage: 'auto',
      targetLanguage: 'vi',
    },
  });

  const sessionType = watch('sessionType');

  useEffect(() => {
    let cancelled = false;
    listMeetings()
      .then((res) => {
        if (!cancelled) setMeetings(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const onSubmit = async (values: CreateMeetingFormValues) => {
    setServerError(null);
    try {
      const sourceLanguage =
        values.sourceLanguage && values.sourceLanguage !== 'auto'
          ? values.sourceLanguage
          : undefined;

      const created =
        values.sessionType === 'TAB'
          ? await createTabSession({
              title: values.title?.trim() || undefined,
              sourceUrl: values.sourceUrl?.trim() || undefined,
              sourceLanguage,
              targetLanguage: values.targetLanguage,
            })
          : await createMeeting({
              title: values.title?.trim() || undefined,
              sourceLanguage,
              targetLanguage: values.targetLanguage,
            });

      navigate(`/meetings/${created.id}`);
    } catch (error) {
      setServerError(extractErrorMessage(error, 'Failed to create session.'));
    }
  };

  return (
    <div className="space-y-7">
      <PageHeader
        title="Meeting Assistant"
        description="Open a live caption room or browser-tab session and generate a summary when you finish."
      />

      <Alert variant="info" title="Supported browser audio sources">
        Browsers require you to pick which audio source to share. Inside the session,
        choose a browser tab via{' '}
        <code className="font-mono-time rounded bg-[#FAF7ED]/80 px-1.5 py-0.5 text-xs">
          getDisplayMedia()
        </code>{' '}
        or your microphone via{' '}
        <code className="font-mono-time rounded bg-[#FAF7ED]/80 px-1.5 py-0.5 text-xs">
          getUserMedia()
        </code>
        .
      </Alert>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>New session</CardTitle>
            <CardDescription>
              Choose session mode and languages before entering the caption room.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              {serverError ? <Alert variant="danger">{serverError}</Alert> : null}

              <div className="space-y-1.5">
                <Label>Session mode</Label>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#ECE7DA] p-1">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setValue('sessionType', 'MEETING')}
                    className={cn(
                      'flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78] cursor-pointer',
                      sessionType === 'MEETING'
                        ? 'bg-[#FAF7ED] text-[#1E1B24] shadow-xs'
                        : 'text-[#575163] hover:text-[#1E1B24]',
                    )}
                  >
                    <Mic className="h-3.5 w-3.5 text-[#2B7A78]" />
                    Meeting
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setValue('sessionType', 'TAB')}
                    className={cn(
                      'flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B7A78] cursor-pointer',
                      sessionType === 'TAB'
                        ? 'bg-[#FAF7ED] text-[#1E1B24] shadow-xs'
                        : 'text-[#575163] hover:text-[#1E1B24]',
                    )}
                  >
                    <Globe className="h-3.5 w-3.5 text-[#2B7A78]" />
                    Browser tab
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="meeting-title">
                  {sessionType === 'TAB' ? 'Tab title (optional)' : 'Meeting title (optional)'}
                </Label>
                <Input
                  id="meeting-title"
                  placeholder={
                    sessionType === 'TAB' ? 'YouTube AI Keynote' : 'Weekly Product Sync'
                  }
                  disabled={isSubmitting}
                  {...register('title')}
                />
                {errors.title ? (
                  <p className="text-xs font-medium text-[#C94242]">
                    {errors.title.message}
                  </p>
                ) : null}
              </div>

              {sessionType === 'TAB' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="tab-source-url">Page URL (optional)</Label>
                  <Input
                    id="tab-source-url"
                    type="url"
                    placeholder="https://www.youtube.com/watch?v=..."
                    disabled={isSubmitting}
                    {...register('sourceUrl')}
                  />
                  {errors.sourceUrl ? (
                    <p className="text-xs font-medium text-[#C94242]">
                      {errors.sourceUrl.message}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="grid gap-4 sm:grid-cols-2">
                <LanguageSelect
                  label="Spoken language"
                  mode="source"
                  allowAuto
                  disabled={isSubmitting}
                  error={errors.sourceLanguage?.message}
                  {...register('sourceLanguage')}
                />
                <LanguageSelect
                  label="Translate to"
                  mode="target"
                  disabled={isSubmitting}
                  error={errors.targetLanguage?.message}
                  {...register('targetLanguage')}
                />
              </div>

              <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
                <Plus className="h-4 w-4" />
                {isSubmitting ? 'Creating...' : 'Open caption room'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Recent sessions</CardTitle>
            <CardDescription>Reopen a past transcript or summary.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {loading ? (
              <div className="p-5">
                <Spinner label="Loading meetings..." />
              </div>
            ) : meetings.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-5 py-10 text-center">
                <Mic className="h-7 w-7 text-[#7B7588]" />
                <p className="text-sm text-[#575163]">No sessions yet.</p>
              </div>
            ) : (
              <ul className="divide-y divide-[#EAE4D4]">
                {meetings.slice(0, 8).map((meeting) => (
                  <li key={meeting.id}>
                    <Link
                      to={`/meetings/${meeting.id}`}
                      className="block px-5 py-3.5 transition-colors hover:bg-[#F3EFE3]/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2B7A78]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          {meeting.sessionType === 'TAB' ? (
                            <Badge variant="warning">Tab</Badge>
                          ) : null}
                          <p className="truncate text-sm font-semibold text-[#1E1B24]">
                            {meeting.title}
                          </p>
                        </div>
                        <StatusBadge status={meeting.status} />
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#575163]">
                        <span>
                          {getLanguageLabel(meeting.sourceLanguage)} →{' '}
                          {getLanguageLabel(meeting.targetLanguage)}
                        </span>
                        <span>
                          {meeting.segmentCount} lines · {formatDateTime(meeting.createdAt)}
                        </span>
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
