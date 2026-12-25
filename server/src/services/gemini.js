import { env } from '../config/env.js';

export function isGeminiConfigured() {
  return Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim().length > 0);
}

/**
 * Calls Gemini strictly from the server using GEMINI_API_KEY and GEMINI_MODEL from .env.
 * If no key is configured or the API is unavailable, returns a clear deterministic fallback
 * explanation computed solely from the provided data.
 */
export async function generateExplanation({ systemInstruction, data, userPrompt, fallbackText }) {
  if (!isGeminiConfigured()) {
    return {
      mode: 'fallback',
      model: null,
      explanation: fallbackText,
      note: 'GEMINI_API_KEY is not set in server/.env. Showing a code-generated explanation from live ERP numbers.',
    };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    env.GEMINI_MODEL
  )}:generateContent`;

  const body = {
    system_instruction: {
      parts: [
        {
          text: `${systemInstruction}\n\nSTRICT RULES:\n- You are strictly READ-ONLY and cannot change any data.\n- All numbers have ALREADY been calculated by the ERP backend code.\n- Use ONLY the exact numbers present in the JSON data provided below. Do NOT invent, guess, or alter any figure.\n- Always format currency amounts in Indian Rupees (₹ / INR), never in USD ($).\n- Keep the response clear, concise, and practical for a small electrical retail shop owner.`,
        },
      ],
    },
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: `${userPrompt}\n\nCalculated ERP Data (JSON):\n${JSON.stringify(data, null, 2)}`,
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 2048,
    },
  };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': env.GEMINI_API_KEY.trim(),
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.warn(`Gemini API returned ${response.status}:`, errText.slice(0, 200));
      return {
        mode: 'fallback',
        model: env.GEMINI_MODEL,
        explanation: fallbackText,
        note: `Gemini API returned HTTP ${response.status}; showing code-generated explanation instead.`,
      };
    }

    const payload = await response.json();
    const text =
      payload?.candidates?.[0]?.content?.parts
        ?.map((part) => part.text || '')
        .join('')
        .trim() || '';

    if (!text) {
      return {
        mode: 'fallback',
        model: env.GEMINI_MODEL,
        explanation: fallbackText,
        note: 'Gemini returned an empty response; showing code-generated explanation instead.',
      };
    }

    return {
      mode: 'gemini',
      model: env.GEMINI_MODEL,
      explanation: text,
      note: null,
    };
  } catch (err) {
    console.warn('Gemini request failed, using fallback:', err.message);
    return {
      mode: 'fallback',
      model: env.GEMINI_MODEL,
      explanation: fallbackText,
      note: 'Could not reach Gemini API; showing code-generated explanation instead.',
    };
  }
}
