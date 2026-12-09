import type { SelectHTMLAttributes } from 'react';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { SOURCE_LANGUAGES, TARGET_LANGUAGES } from '@/lib/languages';

interface LanguageSelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  mode: 'source' | 'target';
  allowAuto?: boolean;
  error?: string;
}

export function LanguageSelect({
  label,
  mode,
  allowAuto = true,
  error,
  id,
  ...props
}: LanguageSelectProps) {
  const selectId = id ?? `${mode}-language`;
  const options =
    mode === 'source'
      ? allowAuto
        ? SOURCE_LANGUAGES
        : SOURCE_LANGUAGES.filter((lang) => lang.code !== 'auto')
      : TARGET_LANGUAGES;

  return (
    <div className="space-y-1.5">
      <Label htmlFor={selectId}>{label}</Label>
      <Select id={selectId} {...props}>
        {options.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.label}
          </option>
        ))}
      </Select>
      {error ? <p className="text-xs font-medium text-[#C94242]">{error}</p> : null}
    </div>
  );
}
