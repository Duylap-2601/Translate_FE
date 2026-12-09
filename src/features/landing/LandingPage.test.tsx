import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { HomeRoute } from '@/components/layout/AuthGuards';
import { SOURCE_LANGUAGES, TARGET_LANGUAGES } from '@/lib/languages';
import { useAuthStore } from '@/stores/auth.store';
import { LandingPage } from './LandingPage';

const PAIR_PATTERN = /^([A-Z]{2,4}) → ([A-Z]{2,4})$/;

function renderLanding() {
  return render(
    <MemoryRouter initialEntries={['/welcome']}>
      <LandingPage />
    </MemoryRouter>,
  );
}

function stubReducedMotion(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

function chipLabels() {
  return screen
    .getAllByRole('listitem')
    .flatMap((item) => item.textContent?.match(PAIR_PATTERN)?.[0] ?? []);
}

describe('LandingPage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('renders one h1 with the hero promise and routes both header CTAs', () => {
    renderLanding();

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Turn any video or meeting into your language',
      }),
    ).toBeInTheDocument();

    for (const link of screen.getAllByRole('link', { name: 'Log in' })) {
      expect(link).toHaveAttribute('href', '/login');
    }
    for (const link of screen.getAllByRole('link', { name: 'Get started' })) {
      expect(link).toHaveAttribute('href', '/register');
    }
    expect(screen.getByRole('link', { name: 'Get started — free' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(screen.getByRole('link', { name: 'Create a free account' })).toHaveAttribute(
      'href',
      '/register',
    );
    expect(screen.queryAllByRole('link')).toHaveLength(8);
  });

  it('shows four capability cards whose language chips come from lib/languages', () => {
    renderLanding();

    for (const title of [
      'Video → subtitles',
      'Live meetings',
      'Audio files',
      'Browser subtitles',
    ]) {
      expect(screen.getByRole('heading', { level: 3, name: title })).toBeInTheDocument();
    }

    const labels = chipLabels();
    expect(labels).toHaveLength(11);
    for (const label of labels) {
      const [source, target] = label.split(' → ');
      expect(SOURCE_LANGUAGES.some((language) => language.code === source.toLowerCase())).toBe(
        true,
      );
      expect(TARGET_LANGUAGES.some((language) => language.code === target.toLowerCase())).toBe(
        true,
      );
    }
  });

  it('steps the five real stages on demand and rests on Run again', () => {
    renderLanding();

    const status = screen.getByText(/^Ready — stage 1 of 5/);
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');

    fireEvent.click(screen.getByRole('button', { name: 'Play demo' }));
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(900 * 3);
    });

    expect(screen.getByText('Translating subtitles... — stage 4 of 5')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '60');

    act(() => {
      vi.advanceTimersByTime(900 * 2);
    });

    expect(screen.getByText('Processing complete.')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');

    fireEvent.click(screen.getByRole('button', { name: 'Run again' }));
    expect(screen.getByText('Queued for audio extraction... — stage 1 of 5')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });

  it('pauses without losing the stage when the control is pressed again', () => {
    renderLanding();

    fireEvent.click(screen.getByRole('button', { name: 'Play demo' }));
    act(() => {
      vi.advanceTimersByTime(900);
    });
    expect(screen.getByText('Downloading media & extracting audio... — stage 2 of 5')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    act(() => {
      vi.advanceTimersByTime(900 * 5);
    });

    expect(screen.getByRole('button', { name: 'Play demo' })).toBeInTheDocument();
    expect(screen.getByText('Downloading media & extracting audio... — stage 2 of 5')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '20');
  });

  it('lists every stage and steps one at a time without a timer under reduced motion', () => {
    stubReducedMotion(true);
    renderLanding();

    for (const label of [
      'Upload',
      'Extract audio',
      'Speech to text',
      'Translate',
      'Save subtitles',
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }

    expect(screen.queryByRole('button', { name: 'Pause' })).not.toBeInTheDocument();
    expect(screen.getByText(/Reduced motion is on/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next step' }));
    act(() => {
      vi.advanceTimersByTime(900 * 10);
    });

    expect(screen.getByText('Downloading media & extracting audio... — stage 2 of 5')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '20');

    for (let step = 0; step < 4; step += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Next step' }));
    }

    expect(screen.getByText('Processing complete.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run again' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Run again' }));
    act(() => {
      vi.advanceTimersByTime(900 * 3);
    });
    expect(screen.getByText('Queued for audio extraction... — stage 1 of 5')).toBeInTheDocument();
  });

  it('renders testimonials, the closing band and the footer with the same destinations', () => {
    renderLanding();

    for (const name of ['Minh Anh', 'Lena Kovács', 'Tomás Oliveira']) {
      expect(screen.getByRole('heading', { level: 3, name })).toBeInTheDocument();
    }
    expect(screen.getByText('Exchange student')).toBeInTheDocument();
    expect(screen.getByText('PhD researcher')).toBeInTheDocument();
    expect(screen.getByText('Language tutor')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Your next video, already subtitled.' })).toBeInTheDocument();
    expect(screen.getByText('© 2026 LinguaFlow')).toBeInTheDocument();
  });

  it('renders at /welcome without any auth provider', () => {
    render(
      <MemoryRouter initialEntries={['/welcome']}>
        <Routes>
          <Route path="/welcome" element={<LandingPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(document.title).toBe('LinguaFlow — video and meeting translation');
  });

  it('serves LandingPage at / when signed out and redirects to /dashboard when signed in', () => {
    useAuthStore.setState({ accessToken: null, refreshToken: null, user: null });
    const { unmount } = render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<HomeRoute />} />
          <Route path="/dashboard" element={<div>Workspace Dashboard</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: 'Turn any video or meeting into your language',
      }),
    ).toBeInTheDocument();
    unmount();

    useAuthStore.setState({ accessToken: 'token-123', refreshToken: 'r-123', user: null });
    render(
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<HomeRoute />} />
          <Route path="/dashboard" element={<div>Workspace Dashboard</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Workspace Dashboard')).toBeInTheDocument();
    useAuthStore.setState({ accessToken: null, refreshToken: null, user: null });
  });
});
