const env = require('../config/env');
const AppError = require('../utils/AppError');

/** The language model is optional. It is used only when OLLAMA_BASE_URL is set. */
const isAvailable = () => Boolean(env.ollamaUrl);

async function ask(prompt, system, { json = false } = {}) {
  if (!isAvailable()) throw new AppError(503, 'AI writing is not set up on this server.');
  let response;
  try {
    response = await fetch(env.ollamaUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: env.ollamaModel, system, prompt, stream: false, ...(json && { format: 'json' }), options: { temperature: 0.4, num_predict: 700 } }),
      signal: AbortSignal.timeout(25_000),
    });
    if (!response.ok) throw new Error(`status ${response.status}`);
    return (await response.json()).response;
  } catch (error) {
    console.error('[ai] request failed:', error.message);
    throw new AppError(503, 'The AI service is not answering. Try again in a moment.');
  }
}

/** Asks for JSON and checks its shape, because a model's answer is untrusted input like any other. */
async function askJSON(prompt, system, schema) {
  const raw = await ask(`${prompt}\n\nReply with JSON only.`, system, { json: true });
  try {
    return schema.parse(JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)));
  } catch {
    throw new AppError(502, 'The AI service sent an answer we could not use. Try again.');
  }
}

module.exports = { isAvailable, ask, askJSON };
