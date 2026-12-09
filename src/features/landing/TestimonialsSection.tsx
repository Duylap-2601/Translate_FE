import { cn } from '@/lib/utils';

interface Testimonial {
  initials: string;
  name: string;
  role: string;
  quote: string;
  cardClass: string;
  avatarClass: string;
}

/** Placeholder quotes (spec OQ-003): roles, no identities, no external avatars. */
const TESTIMONIALS: readonly Testimonial[] = [
  {
    initials: 'MA',
    name: 'Minh Anh',
    role: 'Exchange student',
    quote: 'I drop a lecture recording in, and read it in Vietnamese on the train.',
    cardClass: 'bg-[var(--clay-sun-tint)]',
    avatarClass: 'bg-[var(--clay-sun)]',
  },
  {
    initials: 'LK',
    name: 'Lena Kovács',
    role: 'PhD researcher',
    quote: 'Interview audio turns into a transcript I can actually quote.',
    cardClass: 'bg-[var(--clay-teal-tint)]',
    avatarClass: 'bg-[var(--clay-teal)]',
  },
  {
    initials: 'TO',
    name: 'Tomás Oliveira',
    role: 'Language tutor',
    quote: 'My students follow the captions in both languages at once.',
    cardClass: 'bg-[var(--clay-coral-tint)]',
    avatarClass: 'bg-[var(--clay-coral)]',
  },
];

export function TestimonialsSection() {
  return (
    <section className="px-5 py-12 md:py-16" aria-labelledby="testimonials-heading">
      <div className="mx-auto max-w-[1100px]">
        <h2 id="testimonials-heading" className="text-[28px] leading-tight font-bold">
          Loved by students and researchers
        </h2>
        <p className="mt-3 text-sm text-[#3E394A]">
          People who read two languages at once, every day.
        </p>

        <ul className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {TESTIMONIALS.map((testimonial) => (
            <li key={testimonial.name} className={cn('clay-card p-6', testimonial.cardClass)}>
              <figure>
                <div className="flex items-center gap-4">
                  <span
                    aria-hidden="true"
                    className={cn(
                      'clay-pill grid h-12 w-12 shrink-0 place-items-center text-sm font-bold text-[var(--px-ink)] md:h-[52px] md:w-[52px]',
                      testimonial.avatarClass,
                    )}
                  >
                    {testimonial.initials}
                  </span>
                  <figcaption>
                    <h3 className="text-sm font-bold text-[var(--px-ink)]">{testimonial.name}</h3>
                    <p className="mt-1 text-xs text-[var(--px-muted)]">{testimonial.role}</p>
                  </figcaption>
                </div>
                <blockquote className="mt-5 text-sm leading-6 text-[var(--px-ink)]">
                  {testimonial.quote}
                </blockquote>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
