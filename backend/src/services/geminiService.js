// GoArts AI - Everything that talks to Google Gemini (with Azure OpenAI as an optional second choice)
//
// askAI() and drawPicture() never throw and never invent a result. They return { ok: true, ... } or
// { ok: false, reason }, and aiNotice(reason) turns that reason into a sentence people can read.
import { GoogleGenAI } from '@google/genai';
import { callAzureOpenAI, isAzureOpenAIConfigured } from './azureServices.js';

// All of these have a free tier (checked 2027-01-01, https://ai.google.dev/gemini-api/docs/pricing).
// Each has its own daily limit, so the next one can still answer when one runs out.
const list = (value) => String(value || '').split(',').map((s) => s.trim()).filter(Boolean);
const TEXT_MODELS = () => {
  const own = list(process.env.GEMINI_TEXT_MODELS);
  return own.length ? own : ['gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];
};
// Pictures have no free tier: about $0.034 each, and the key needs billing switched on.
const IMAGE_MODELS = () => {
  const own = list(process.env.GEMINI_IMAGE_MODELS);
  return own.length ? own : ['gemini-3.1-flash-lite-image', 'gemini-nano-banana-2.1'];
};
const ONE_TRY_MS = 25000;
const ALL_TRIES_MS = 45000;

const geminiKey = () => (process.env.GEMINI_API_KEY || '').trim();
export const isGeminiConfigured = () => Boolean(geminiKey());
export const isAIConfigured = () => isGeminiConfigured() || isAzureOpenAIConfigured();

const NOTICES = {
  no_key: 'AI writing is not switched on yet. GoArts needs a Gemini key on its server.',
  bad_key: 'AI writing is not working because Google did not accept the GoArts Gemini key.',
  quota: 'AI has reached its limit for now. Please try again in a few minutes.',
  billing: 'AI pictures need billing switched on for the GoArts Gemini key. Your own photos work without it.',
  blocked: 'Google declined that request. Please describe it in a different way.',
  busy: 'AI did not answer in time. Please try again.',
};
export const aiNotice = (reason) => NOTICES[reason] || NOTICES.busy;

const describe = (err) => String(err?.message || err).replace(/AIza[\w-]{10,}/g, '[key]').slice(0, 300);

function reasonFor(err, { picture = false } = {}) {
  const status = Number(err?.status || err?.code) || 0;
  const message = describe(err);
  if (status === 401 || status === 403 || /API[_ ]key/i.test(message)) return 'bad_key';
  // "limit: 0" is how Google says that the free tier does not cover this model
  if (picture && ((status === 429 && /limit: 0\b|free_tier/i.test(message)) || /billing/i.test(message))) return 'billing';
  if (status === 429) return 'quota';
  return 'busy';
}

/** Calls each model in turn until one gives `read(response)` something to work with. */
async function tryModels(models, request, read, options = {}) {
  if (!isGeminiConfigured()) return { ok: false, reason: 'no_key' };
  const ai = new GoogleGenAI({ apiKey: geminiKey() });
  const deadline = Date.now() + ALL_TRIES_MS;
  let reason = 'busy';
  let detail = '';
  for (const model of models) {
    const left = deadline - Date.now();
    if (left < 2000) break;
    try {
      const abortSignal = AbortSignal.timeout(Math.min(options.picture ? ALL_TRIES_MS : ONE_TRY_MS, left));
      const response = await ai.models.generateContent({ ...request, model, config: { ...request.config, abortSignal } });
      const result = read(response);
      if (result) return { ok: true, model, ...result };
      reason = response?.promptFeedback?.blockReason || /SAFETY|PROHIBITED|BLOCK/.test(response?.candidates?.[0]?.finishReason || '') ? 'blocked' : 'busy';
      detail = `${model}: no usable answer`;
    } catch (err) {
      reason = reasonFor(err, options);
      detail = `${model}: ${describe(err)}`;
    }
    console.warn(`[Gemini] ${detail}`);
    if (reason === 'bad_key' || reason === 'blocked') break;
  }
  return { ok: false, reason, detail };
}

/** Phone numbers, emails and long ID numbers never leave GoArts. Applied to everything sent to an AI. */
const withoutContacts = (value) => String(value ?? '')
  .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
  .replace(/(?:\+?\d[\s-]?){10,}/g, '[number] ');

export function parseJson(text) {
  try {
    const value = JSON.parse(String(text).replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/, '').trim());
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

/**
 * Asks for an answer as JSON in the shape of `schema` (a Gemini response schema).
 * `image` is { type, data (base64) }, or a list of them.
 * `accept(data)` can turn down an answer that is not usable, so the next model is tried.
 */
export async function askAI({ system, prompt, schema, accept = () => true, image }) {
  const safePrompt = withoutContacts(prompt);
  const images = [].concat(image || []);
  const result = await tryModels(
    TEXT_MODELS(),
    { contents: images.length ? [...images.map(({ type, data }) => ({ inlineData: { mimeType: type, data } })), { text: safePrompt }] : safePrompt, config: { systemInstruction: system, responseMimeType: 'application/json', responseSchema: schema } },
    (response) => {
      const data = parseJson(response?.text);
      return data && accept(data) ? { data } : null;
    }
  );
  if (result.ok || images.length || !isAzureOpenAIConfigured()) return result;
  const azure = await callAzureOpenAI([
    { role: 'system', content: `${system}\nAnswer only with JSON in this shape: ${JSON.stringify(schema)}` },
    { role: 'user', content: safePrompt },
  ], { response_format: { type: 'json_object' }, max_tokens: 3000, timeoutMs: ONE_TRY_MS });
  const data = azure && parseJson(azure.content);
  return data && accept(data) ? { ok: true, data, model: azure.model } : result;
}

/** Makes one picture. Returns it as a data URL. */
export function drawPicture({ prompt, aspectRatio = '3:4' }) {
  return tryModels(
    IMAGE_MODELS(),
    { contents: withoutContacts(prompt), config: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio } } },
    (response) => {
      const image = response?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      return image ? { image: `data:${image.mimeType || 'image/png'};base64,${image.data}` } : null;
    },
    { picture: true }
  );
}

// Short helpers for response schemas
export const S = {
  text: (description) => ({ type: 'STRING', ...(description ? { description } : {}) }),
  number: (description) => ({ type: 'NUMBER', ...(description ? { description } : {}) }),
  oneOf: (values) => ({ type: 'STRING', enum: values }),
  list: (items, description) => ({ type: 'ARRAY', items, ...(description ? { description } : {}) }),
  object: (properties, optional = []) => ({
    type: 'OBJECT', properties, required: Object.keys(properties).filter((k) => !optional.includes(k)),
  }),
};

const planSchema = S.object({
  eventType: S.text(),
  city: S.text('City, or an empty string if it was not given'),
  budget: S.number('Total entertainment budget in rupees, or 0 if it was not given'),
  audienceSize: S.number('Guests, or 0 if it was not given'),
  language: S.text('Empty string if it was not given'),
  suggestedCategories: S.list(S.oneOf(['Singer', 'Band', 'DJ', 'Dancer', 'Comedian', 'Instrumentalist', 'Magician', 'Cultural Troupe']), 'One to three kinds of artist, most important first'),
  budgetAllocation: S.list(S.object({ category: S.text(), allocated: S.number('Rupees'), note: S.text() })),
  timeline: S.list(S.object({ time: S.text('Such as "6 weeks before" or "7:30 PM"'), task: S.text() })),
  technicalRequirements: S.list(S.text()),
  assumptions: S.list(S.text()),
});

export const planEventWithAI = (wish) => askAI({
  system: 'You plan live entertainment for events in India. Be specific to what the host wrote, use plain English and short sentences, and never invent artists, venues or discounts.',
  prompt: `Plan the entertainment for this event. Everything the host gave is below; words in the description win over an empty field.
${JSON.stringify(wish, null, 1)}

Rules:
- Read numbers the Indian way: "5 lakh" is 500000, "50k" is 50000. Never confuse the number of guests with the budget.
- The budget covers artists, sound, lights and stage. The allocations must add up to the budget. If no budget was given, work out a sensible one and say so in assumptions.
- timeline: 4 to 6 steps before the day, then 4 to 7 timed steps for the day itself.
- technicalRequirements: 4 to 7 items that suit this crowd size and these artists.
- assumptions: only what you had to guess, and anything the host should check, such as loudspeaker rules after 10 PM.`,
  schema: planSchema,
  accept: (d) => d.suggestedCategories?.length > 0 && d.budgetAllocation?.length > 0,
});
