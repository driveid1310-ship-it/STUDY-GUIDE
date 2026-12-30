import { z } from 'zod';
import { ALLOWED_IMAGE_MIME_TYPES, type SolveRequest } from '../types.js';

const BASE64_REGEX = /^[A-Za-z0-9+/]+={0,2}$/;

export function createSolveRequestSchema(maxQuestionChars: number, maxImageBytes: number) {
  const imageSchema = z.object({
    mimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
    data: z
      .string()
      .min(16, 'Image payload is too small or invalid.')
      .refine((val) => {
        const cleaned = val.replace(/\s+/g, '');
        if (!BASE64_REGEX.test(cleaned)) return false;
        const estimatedBytes = Math.floor((cleaned.length * 3) / 4);
        return estimatedBytes <= maxImageBytes;
      }, `Image must be valid base64 and no larger than ${Math.round(maxImageBytes / (1024 * 1024))} MB.`),
  });

  return z
    .object({
      mode: z.enum(['mcq', 'code', 'explanation', 'smart']).default('mcq'),
      question: z.string().max(maxQuestionChars, `Question exceeds ${maxQuestionChars} characters.`).default(''),
      image: imageSchema.optional(),
      provider: z.enum(['gemini', 'anthropic', 'openai']).optional(),
      model: z
        .string()
        .trim()
        .min(2)
        .max(80)
        .regex(/^[a-zA-Z0-9._:-]+$/, 'Invalid model identifier format.')
        .optional(),
    })
    .superRefine((val, ctx) => {
      if (!val.question.trim() && !val.image) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please provide a question or attach an image.',
          path: ['question'],
        });
      }
    });
}

export function normalizeImageData(req: SolveRequest): SolveRequest {
  if (!req.image) return req;
  return {
    ...req,
    image: {
      ...req.image,
      data: req.image.data.replace(/\s+/g, ''),
    },
  };
}
