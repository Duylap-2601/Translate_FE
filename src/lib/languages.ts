export const SOURCE_LANGUAGES = [
  { code: 'auto', label: 'Auto Detect', bcp47: 'en-US' },
  { code: 'en', label: 'English', bcp47: 'en-US' },
  { code: 'vi', label: 'Vietnamese', bcp47: 'vi-VN' },
  { code: 'ja', label: 'Japanese', bcp47: 'ja-JP' },
  { code: 'ko', label: 'Korean', bcp47: 'ko-KR' },
  { code: 'zh', label: 'Chinese', bcp47: 'zh-CN' },
  { code: 'fr', label: 'French', bcp47: 'fr-FR' },
  { code: 'de', label: 'German', bcp47: 'de-DE' },
  { code: 'es', label: 'Spanish', bcp47: 'es-ES' },
  { code: 'th', label: 'Thai', bcp47: 'th-TH' },
] as const;

export const TARGET_LANGUAGES = [
  { code: 'vi', label: 'Vietnamese', bcp47: 'vi-VN' },
  { code: 'en', label: 'English', bcp47: 'en-US' },
  { code: 'ja', label: 'Japanese', bcp47: 'ja-JP' },
  { code: 'ko', label: 'Korean', bcp47: 'ko-KR' },
  { code: 'zh', label: 'Chinese', bcp47: 'zh-CN' },
  { code: 'fr', label: 'French', bcp47: 'fr-FR' },
  { code: 'de', label: 'German', bcp47: 'de-DE' },
  { code: 'es', label: 'Spanish', bcp47: 'es-ES' },
  { code: 'th', label: 'Thai', bcp47: 'th-TH' },
] as const;

export type SourceLanguageCode = (typeof SOURCE_LANGUAGES)[number]['code'];
export type TargetLanguageCode = (typeof TARGET_LANGUAGES)[number]['code'];

export function getLanguageLabel(code: string | null | undefined): string {
  if (!code || code === 'auto') return 'Auto Detect';
  const found = SOURCE_LANGUAGES.find((lang) => lang.code === code);
  return found ? found.label : code.toUpperCase();
}

export function getSpeechLocale(code: string | null | undefined): string {
  if (!code) return 'en-US';
  const found = TARGET_LANGUAGES.find((lang) => lang.code === code);
  return found ? found.bcp47 : code;
}
