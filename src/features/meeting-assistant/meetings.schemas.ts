import { z } from 'zod';

export const createMeetingSchema = z.object({
  sessionType: z.enum(['MEETING', 'TAB']),
  title: z
    .string()
    .max(200, 'Title must be at most 200 characters')
    .optional(),
  sourceUrl: z
    .string()
    .max(2048, 'URL must be at most 2048 characters')
    .optional(),
  sourceLanguage: z.string().optional(),
  targetLanguage: z.string().min(1, 'Target language is required'),
});

export type CreateMeetingFormValues = z.infer<typeof createMeetingSchema>;
