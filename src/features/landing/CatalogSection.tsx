import { FileAudio, Languages, Mic, Video, type LucideIcon } from 'lucide-react';
import type { SourceLanguageCode, TargetLanguageCode } from '@/lib/languages';
import { cn } from '@/lib/utils';

type Pair = readonly [SourceLanguageCode, TargetLanguageCode];

interface CatalogCard {
  icon: LucideIcon;
  title: string;
  description: string;
  cardClass: string;
  tileClass: string;
  chipClass: string;
  pairs: readonly Pair[];
}

/**
 * Capability preview, not a course catalog (spec: "What you can translate").
 * Fill pairs follow wireframes/catalog.svg: tint body + vibrant icon tile and
 * language chips, every label in --px-ink.
 */
const CATALOG_CARDS: readonly CatalogCard[] = [
  {
    icon: Video,
    title: 'Video → subtitles',
    description: 'Bilingual captions from any video file.',
    cardClass: 'bg-[var(--clay-coral-tint)]',
    tileClass: 'bg-[var(--clay-coral)]',
    chipClass: 'bg-[var(--clay-coral)]',
    pairs: [
      ['en', 'vi'],
      ['ja', 'vi'],
      ['ko', 'vi'],
    ],
  },
  {
    icon: Mic,
    title: 'Live meetings',
    description: 'Follow a call with captions as people speak.',
    cardClass: 'bg-[var(--clay-teal-tint)]',
    tileClass: 'bg-[var(--clay-teal)]',
    chipClass: 'bg-[var(--clay-teal)]',
    pairs: [
      ['en', 'vi'],
      ['ja', 'vi'],
      ['ko', 'vi'],
    ],
  },
  {
    icon: FileAudio,
    title: 'Audio files',
    description: 'Translated transcripts from MP3 and WAV.',
    cardClass: 'bg-[var(--clay-violet-tint)]',
    tileClass: 'bg-[var(--clay-violet)]',
    chipClass: 'bg-[var(--clay-violet)]',
    pairs: [
      ['en', 'vi'],
      ['ja', 'vi'],
      ['ko', 'vi'],
    ],
  },
  {
    icon: Languages,
    title: 'Browser subtitles',
    description: 'YouTube & Facebook captions, in your browser.',
    cardClass: 'bg-[var(--clay-sun-tint)]',
    tileClass: 'bg-[var(--clay-sun)]',
    chipClass: 'bg-[var(--clay-sun)]',
    pairs: [
      ['en', 'vi'],
      ['ja', 'vi'],
    ],
  },
];

export function CatalogSection() {
  return (
    <section className="px-5 py-12 md:py-16" aria-labelledby="catalog-heading">
      <div className="mx-auto max-w-[1100px]">
        <h2 id="catalog-heading" className="text-[28px] leading-tight font-bold">
          What you can translate
        </h2>
        <p className="mt-3 text-sm text-[#3E394A]">
          Four ways in: video, meetings, audio files, and subtitles right in the browser.
        </p>

        <ul className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {CATALOG_CARDS.map((card) => {
            const Icon = card.icon;

            return (
              <li key={card.title} className={cn('clay-card p-6', card.cardClass)}>
                <span
                  aria-hidden="true"
                  className={cn('clay-tile grid h-14 w-14 place-items-center', card.tileClass)}
                >
                  <Icon aria-hidden="true" className="h-6 w-6 text-[var(--px-ink)]" />
                </span>
                <h3 className="mt-6 text-[17px] font-bold text-[var(--px-ink)]">{card.title}</h3>
                <p className="mt-2 text-[13px] text-[var(--px-muted)]">{card.description}</p>
                <ul className="mt-5 flex flex-wrap gap-2">
                  {card.pairs.map(([source, target]) => (
                    <li
                      key={`${source}-${target}`}
                      className={cn(
                        'clay-chip px-3 py-1.5 text-[11px] font-bold text-[var(--px-ink)]',
                        card.chipClass,
                      )}
                    >
                      {`${source.toUpperCase()} → ${target.toUpperCase()}`}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
