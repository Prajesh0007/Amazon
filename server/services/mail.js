const env = require('../config/env');

const isOn = () => Boolean(env.resendKey && env.mailFrom);

/** Sends one plain email through Resend. What it reports has already happened, so a failure is logged and never undoes it. */
async function sendMail(to, subject, text) {
  if (!isOn()) return false;
  try {
    const response = await fetch(env.resendUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.resendKey}`, 'Content-Type': 'application/json', 'User-Agent': 'amazon-clone/1.0' },
      body: JSON.stringify({ from: env.mailFrom, to: [to], subject, text }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) console.error('[mail] refused:', response.status);
    return response.ok;
  } catch (error) {
    console.error('[mail] not sent:', error.name);
    return false;
  }
}

module.exports = { sendMail, isOn };
