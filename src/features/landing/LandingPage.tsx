import { useEffect } from 'react';
import { Play } from 'lucide-react';
import { BrandMark } from '@/components/layout/BrandMark';
import { CatalogSection } from './CatalogSection';
import { ClayButtonLink, ClayTextLink } from './ClayButton';
import { PipelineDemo } from './PipelineDemo';
import { TestimonialsSection } from './TestimonialsSection';

const DOCUMENT_TITLE = 'LinguaFlow — video and meeting translation';

/**
 * Public marketing route `/welcome` (spec: docs/agent/specs/landing-page/spec.md).
 * Own chrome, no AppShell; no API client, store or auth state — the page renders
 * identically signed in or out (BR-001, BR-006).
 */
export function LandingPage() {
  useEffect(() => {
    const previous = document.title;
    document.title = DOCUMENT_TITLE;
    return () => {
      document.title = previous;
    };
  }, []);

  return (
    <div className="clay-landing min-h-screen">
      <header className="border-b border-[var(--clay-hairline)] bg-[var(--px-surface)]">
        <div className="mx-auto flex h-16 max-w-[1100px] items-center gap-4 px-5 md:h-[68px]">
          <span className="flex items-center gap-3">
            <BrandMark />
            <span className="text-[17px] font-bold tracking-tight">LinguaFlow</span>
          </span>
          <nav aria-label="Account" className="ml-auto flex items-center gap-3">
            <ClayTextLink to="/login" className="hidden sm:inline-flex">
              Log in
            </ClayTextLink>
            <ClayButtonLink to="/register" size="sm">
              Get started
            </ClayButtonLink>
          </nav>
        </div>
      </header>

      <main>
        <section className="px-5 py-12 md:py-16" aria-labelledby="hero-heading">
          <div className="mx-auto grid max-w-[1100px] items-center gap-10 lg:grid-cols-2">
            <div>
              <h1
                id="hero-heading"
                className="text-[32px] leading-[1.15] font-bold md:text-[38px] md:leading-[44px]"
              >
                Turn any video or meeting into your language
              </h1>
              <p className="mt-4 text-base text-[#3E394A]">
                Bilingual subtitles and live meeting translation, from one upload.
              </p>

              <div className="mt-8 flex flex-col items-stretch gap-4 sm:flex-row sm:items-center">
                <ClayButtonLink to="/register" size="lg" className="w-full sm:w-auto">
                  Get started — free
                </ClayButtonLink>
                <ClayTextLink to="/login" className="justify-center sm:justify-start">
                  Log in
                </ClayTextLink>
              </div>

              <ul className="mt-8 flex flex-wrap gap-3">
                <li className="clay-chip bg-[var(--clay-teal-tint)] px-4 py-2 text-xs text-[var(--px-ink)]">
                  Video → bilingual subtitles
                </li>
                <li className="clay-chip bg-[var(--clay-teal-tint)] px-4 py-2 text-xs text-[var(--px-ink)]">
                  Live meeting translation
                </li>
              </ul>
            </div>

            <div className="clay-panel bg-[var(--clay-teal-tint)] p-6 md:p-8">
              <div className="clay-card bg-[var(--px-surface)] p-5">
                <p className="text-[11px] text-[var(--px-muted)]">Live captions</p>
                <p className="mt-3 text-[15px] leading-relaxed font-semibold text-[var(--px-ink)]">
                  Chúng ta sẽ chốt phạm vi phát hành.
                </p>
                <p className="mt-2 text-[13px] text-[var(--px-muted)]">
                  We will lock the release scope.
                </p>
                <p className="font-mono-time mt-2 text-[11px] text-[var(--px-muted)]">00:14 – 00:19</p>
              </div>
              <div className="mt-5 flex items-center justify-between">
                <span className="clay-chip bg-[var(--clay-teal)] px-4 py-2 text-xs font-bold text-[var(--px-ink)]">
                  EN → VI
                </span>
                <span
                  aria-hidden="true"
                  className="clay-pill hidden h-14 w-14 place-items-center bg-[var(--clay-violet)] sm:grid"
                >
                  <Play aria-hidden="true" className="h-5 w-5 text-[var(--px-ink)]" />
                </span>
              </div>
            </div>
          </div>
        </section>

        <CatalogSection />
        <PipelineDemo />
        <TestimonialsSection />

        <section className="px-5 py-12 md:px-10 md:py-16" aria-labelledby="cta-heading">
          <div className="clay-panel mx-auto max-w-[1200px] bg-[var(--clay-coral)] px-6 py-12 md:px-14 md:py-16">
            <h2 id="cta-heading" className="text-[30px] leading-tight font-bold text-[var(--px-ink)]">
              Your next video, already subtitled.
            </h2>
            <p className="mt-4 text-[15px] text-[var(--px-ink)]">
              Free to start. Upload a video and read the bilingual subtitles.
            </p>
            <div className="mt-8 flex flex-col items-stretch gap-4 sm:flex-row sm:items-center">
              <ClayButtonLink to="/register" variant="ink" size="lg" className="w-full sm:w-auto">
                Create a free account
              </ClayButtonLink>
              <ClayTextLink to="/login" ring="ink" className="justify-center sm:justify-start">
                Log in
              </ClayTextLink>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--clay-hairline)] bg-[var(--px-surface)]">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-center gap-x-6 gap-y-1 px-5 py-8">
          <span className="flex items-center gap-3">
            <BrandMark />
            <span className="text-sm font-bold tracking-tight">LinguaFlow</span>
          </span>
          <nav aria-label="Footer" className="ml-auto flex items-center gap-4">
            <ClayTextLink to="/login">Log in</ClayTextLink>
            <ClayTextLink to="/register">Get started</ClayTextLink>
          </nav>
        </div>
        <p className="mx-auto max-w-[1100px] px-5 pb-8 text-xs text-[var(--px-muted)]">
          © 2026 LinguaFlow
        </p>
      </footer>
    </div>
  );
}

export default LandingPage;
