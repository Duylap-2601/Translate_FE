import { Sparkles } from 'lucide-react';
import { BrandMark } from '@/components/layout/BrandMark';

export function AuthShowcase() {
  return (
    <div className="hidden flex-col justify-between border-r border-[#DFD8C5] bg-gradient-to-br from-[#D2F5F2] via-[#ECE7DA] to-[#E9E2FF] p-12 lg:flex">
      <div className="flex items-center gap-3">
        <BrandMark size={34} />
        <span className="text-lg font-bold tracking-tight text-[#1E1B24]">
          LinguaFlow
        </span>
      </div>

      <div className="max-w-md space-y-7">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#FAF7ED]/90 px-3.5 py-1.5 text-xs font-semibold text-[#144B48] shadow-xs">
          <Sparkles className="h-3.5 w-3.5 text-[#2B7A78]" aria-hidden="true" />
          Bilingual Video &amp; Meeting Studio
        </div>

        <h2 className="text-3xl leading-tight font-bold tracking-tight text-[#1E1B24]">
          Bilingual captions and meeting logs in one calm workspace.
        </h2>

        <div className="rounded-3xl border border-white/75 bg-[#FAF7ED] p-6 shadow-[0_24px_48px_-20px_rgba(30,27,36,0.2),0_8px_18px_-8px_rgba(30,27,36,0.1)]">
          <div className="flex items-center justify-between gap-3">
            <span className="rounded-full bg-[#2BC4B8] px-3 py-1 text-xs font-bold text-[#1E1B24]">
              EN → VI
            </span>
            <span className="font-mono-time text-xs font-medium text-[#575163]">
              00:14 – 00:19
            </span>
          </div>
          <div className="mt-4 space-y-2">
            <p className="text-base leading-relaxed font-semibold text-[#1E1B24]">
              Chúng ta sẽ chốt phạm vi phát hành trước thứ Năm tuần này.
            </p>
            <p className="text-sm leading-relaxed text-[#575163]">
              We will lock the release scope before this Thursday.
            </p>
          </div>
        </div>
      </div>

      <p className="text-xs font-medium text-[#575163]">
        AI keys and audio processing remain securely on the server.
      </p>
    </div>
  );
}
