import { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { stageLabel } from '@/features/video-translator/processing-stage';
import type { ProcessingStage, ProcessingStatus } from '@/types/api';
import { cn } from '@/lib/utils';
import { ClayButton } from './ClayButton';

/** The five real processor stages (processing-stage.ts) as plain labels. */
const STAGES: ReadonlyArray<{ label: string; stage: ProcessingStage }> = [
  { label: 'Upload', stage: 'queued' },
  { label: 'Extract audio', stage: 'extracting_audio' },
  { label: 'Speech to text', stage: 'transcribing' },
  { label: 'Translate', stage: 'translating' },
  { label: 'Save subtitles', stage: 'persisting' },
];

const DEMO_STATUS: ProcessingStatus = 'PROCESSING';
const STEP_MS = 900;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(REDUCED_MOTION_QUERY).matches,
  );

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  return reduced;
}

export function PipelineDemo() {
  const reducedMotion = usePrefersReducedMotion();
  const [completed, setCompleted] = useState(0);
  const [running, setRunning] = useState(false);
  const [started, setStarted] = useState(false);

  const isDone = completed === STAGES.length;
  const isRunning = running && !reducedMotion && !isDone;

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      setCompleted((value) => Math.min(value + 1, STAGES.length));
    }, STEP_MS);
    return () => window.clearInterval(timer);
  }, [isRunning]);

  const activeIndex = Math.min(completed, STAGES.length - 1);
  const percent = Math.round((completed / STAGES.length) * 100);
  const status = isDone
    ? stageLabel('completed', 'COMPLETED')
    : started
      ? `${stageLabel(STAGES[activeIndex].stage, DEMO_STATUS)} — stage ${activeIndex + 1} of ${STAGES.length}`
      : `Ready — stage 1 of ${STAGES.length}. Press ${reducedMotion ? 'Next step' : 'Play demo'} to step through.`;
  const controlLabel = isDone
    ? 'Run again'
    : reducedMotion
      ? 'Next step'
      : isRunning
        ? 'Pause'
        : 'Play demo';

  const handleControl = () => {
    setStarted(true);
    if (isDone) {
      setCompleted(0);
      setRunning(!reducedMotion);
      return;
    }
    if (reducedMotion) {
      setCompleted((value) => Math.min(value + 1, STAGES.length));
      return;
    }
    setRunning((value) => !value);
  };

  return (
    <section className="px-5 py-12 md:py-16" aria-labelledby="pipeline-heading">
      <div className="mx-auto max-w-[1100px]">
        <h2 id="pipeline-heading" className="text-[28px] leading-tight font-bold">
          Watch the pipeline
        </h2>
        <p className="mt-3 text-sm text-[#3E394A]">
          The same five stages every upload goes through — stepped by hand.
        </p>

        <div className="clay-panel mt-8 bg-[var(--clay-violet-tint)] p-6 md:p-8">
          <div className="relative">
            <span
              aria-hidden="true"
              className="absolute top-4 bottom-4 left-[17px] w-[3px] rounded-full bg-[var(--clay-track)] md:top-[17px] md:right-[10%] md:bottom-auto md:left-[10%] md:h-[3px] md:w-auto"
            />
            <ol className="relative flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
            {STAGES.map((stage, index) => {
              const isStageDone = index < completed;
              const isActive = !isDone ? index === completed : index === activeIndex;

              return (
                <li
                  key={stage.stage}
                  className="relative flex items-center gap-4 md:flex-1 md:flex-col md:gap-2 md:text-center"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold text-[var(--px-ink)]',
                      isActive
                        ? 'bg-[var(--clay-violet)] shadow-[0_0_0_6px_rgba(167,139,250,0.35)]'
                        : isStageDone
                          ? 'bg-[var(--clay-teal)]'
                          : 'bg-[var(--px-surface)] ring-2 ring-[var(--clay-track)]',
                    )}
                  >
                    {index + 1}
                  </span>
                  <span
                    className={cn(
                      'text-xs text-[var(--px-ink)]',
                      isActive || isStageDone ? 'font-bold' : 'font-medium',
                    )}
                  >
                    {stage.label}
                  </span>
                </li>
              );
            })}
            </ol>
          </div>

          <div
            role="progressbar"
            aria-label="Demo pipeline progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="clay-bar mt-6 h-4 w-full overflow-hidden bg-[var(--px-canvas)]"
          >
            <div
              className="clay-bar-fill h-full bg-[var(--clay-teal)]"
              style={{ width: `${percent}%` }}
            />
          </div>

          <p aria-live="polite" className="mt-4 text-xs text-[var(--px-ink)]">
            {status}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
            <ClayButton onClick={handleControl} size="md" className="min-w-[168px]">
              {isRunning ? (
                <Pause aria-hidden="true" className="h-4 w-4" />
              ) : (
                <Play aria-hidden="true" className="h-4 w-4" />
              )}
              {controlLabel}
            </ClayButton>
            <p className="text-[11px] text-[var(--px-muted)]">
              Demo only — no upload happens, nothing is sent anywhere.
            </p>
          </div>

          {reducedMotion ? (
            <p className="mt-3 text-[11px] text-[var(--px-ink)]">
              Reduced motion is on: the demo never auto-advances. Each click moves one stage.
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}
