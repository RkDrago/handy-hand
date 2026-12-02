import { config } from './config.js'

/**
 * Send the signup verification code.
 *
 * With `RESEND_API_KEY` set the code goes out over Resend's HTTP API. Without a
 * key (local development) it is printed to the server console so the flow can
 * still be completed end to end — and, when `exposeOtp` is on, the route also
 * returns it to the browser.
 */
export async function sendOtpEmail({ to, code, name }) {
  const firstName = name?.split(' ')[0] || 'there'
  const subject = `${code} is your HandyHands verification code`
  const text =
    `Hi ${firstName},\n\n` +
    `Your HandyHands verification code is ${code}.\n` +
    `It expires in ${Math.round(config.otpTtlMs / 60000)} minutes.\n\n` +
    `If you did not create an account, you can ignore this email.`
  const html = `
    <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:480px">
      <h2 style="color:#0f766e;margin:0 0 8px">Verify your email</h2>
      <p style="color:#475569;margin:0 0 16px">Hi ${firstName}, use this code to finish creating your HandyHands account.</p>
      <p style="font-size:32px;font-weight:700;letter-spacing:6px;color:#0f172a;margin:0 0 16px">${code}</p>
      <p style="color:#94a3b8;font-size:13px;margin:0">It expires in ${Math.round(config.otpTtlMs / 60000)} minutes. If you did not request this, ignore this email.</p>
    </div>`.trim()

  if (!config.resendApiKey) {
    if (!config.isProduction) {
      console.log(`[handyhands] verification code for ${to}: ${code} (no RESEND_API_KEY — email not sent)`)
    }
    return { delivered: false, channel: 'console' }
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: config.mailFrom, to: [to], subject, text, html }),
    })
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      console.warn(`[handyhands] Resend rejected the email (${response.status}): ${detail.slice(0, 300)}`)
      if (!config.isProduction) console.log(`[handyhands] verification code for ${to}: ${code}`)
      return { delivered: false, channel: 'resend', error: `Resend responded ${response.status}` }
    }
    return { delivered: true, channel: 'resend' }
  } catch (error) {
    console.warn(`[handyhands] could not reach Resend: ${error?.message ?? error}`)
    if (!config.isProduction) console.log(`[handyhands] verification code for ${to}: ${code}`)
    return { delivered: false, channel: 'resend', error: error?.message ?? 'network error' }
  }
}
