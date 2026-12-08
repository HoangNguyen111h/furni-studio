import { GoogleGenAI } from '@google/genai';
import { env } from './env.js';
import { AppError } from '../shared/errors.js';

let client = null;

/**
 * Khởi tạo và trả về Gemini AI client dùng chung (singleton).
 */
export function getGeminiClient() {
  if (!env.gemini.apiKey) {
    throw new AppError(503, 'GEMINI_NOT_CONFIGURED', 'Gemini API key is not configured');
  }
  if (!client) {
    client = new GoogleGenAI({ apiKey: env.gemini.apiKey });
  }
  return client;
}

