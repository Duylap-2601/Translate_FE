import { BrandMark } from '@/components/layout/AppShell';

export function AuthShowcase() {
  return (
    <div className="hidden flex-col justify-between border-r-2 border-[#1E1B24] bg-[#D6D0BC] p-10 lg:flex">
      <div className="flex items-center gap-3">
        <BrandMark />
        <span className="font-pixel text-base font-bold text-[#1E1B24]">
          LinguaFlow
        </span>
      </div>

      <div className="max-w-md space-y-6">
        <h2 className="font-pixel text-xl leading-snug font-bold text-[#1E1B24]">
          Bilingual captions and meeting logs in one pixel studio.
        </h2>

        <div className="pixel-box">
          <div className="flex items-center justify-between border-b-2 border-[#1E1B24] bg-[#2B7A78] px-3.5 py-2 text-xs text-[#FAF7ED]">
            <span className="font-pixel">SUBTITLE TRACK</span>
            <span className="font-mono-time">00:14 – 00:19</span>
          </div>
          <div className="space-y-2 p-4">
            <p className="text-sm font-semibold leading-relaxed text-[#1E1B24]">
              Chúng ta sẽ chốt phạm vi phát hành trước thứ Năm tuần này.
            </p>
            <p className="text-xs leading-relaxed text-[#575163]">
              We will lock the release scope before this Thursday.
            </p>
          </div>
        </div>
      </div>

      <p className="font-pixel text-[11px] text-[#3E394A]">
        AI KEYS AND AUDIO PROCESSING STAY ON SERVER.
      </p>
    </div>
  );
}
