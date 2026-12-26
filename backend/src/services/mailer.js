const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = value => value.replace(/[&<>"']/g, char => entities[char]);

async function send({ to, subject, htmlContent }, transport = fetch) {
  const mode = process.env.EMAIL_MODE || 'console';
  if (mode === 'console' && process.env.NODE_ENV !== 'production') {
    // Do not log recipient addresses or links containing bearer credentials.
    console.info('Local email preview:', subject, '(set EMAIL_MODE=brevo, BREVO_API_KEY, and MAIL_FROM in backend/.env to send real emails)');
    return 'console';
  }
  if (mode !== 'brevo' || !process.env.BREVO_API_KEY || !process.env.MAIL_FROM) {
    throw new Error('Email is not configured');
  }
  const response = await transport('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      sender: { email: process.env.MAIL_FROM, name: 'TCE Connect' },
      to: [{ email: to }], subject, htmlContent
    })
  });
  if (!response.ok) {
    console.error('Email provider rejected message with status:', response.status);
    throw new Error('Email provider rejected message');
  }
  return 'sent';
}

function invitation(to, team, event, token) {
  const base = process.env.FRONTEND_URL || 'http://localhost:5173';
  const url = new URL('/invite', base);
  const isLocalHttp = process.env.NODE_ENV !== 'production' &&
    url.protocol === 'http:' &&
    (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
  if (process.env.EMAIL_MODE === 'brevo' && url.protocol !== 'https:' && !isLocalHttp) {
    throw new Error('Configure an HTTPS frontend URL');
  }
  url.searchParams.set('token', token);
  return module.exports.send({
    to, subject: 'TCE Connect team invitation',
    htmlContent: '<p>You are invited to join ' + escapeHtml(team) + ' for ' + escapeHtml(event) +
      '.</p><p><a href="' + escapeHtml(url.href) + '">Review invitation</a></p>' +
      '<p>Sign in with the invited account to accept or decline.</p>'
  });
}

async function notifyDisbanded(notice) {
  if (!notice) return 0;
  const { emails, team, event } = notice;
  const results = await Promise.allSettled(emails.map(to => module.exports.send({
    to, subject: 'TCE Connect team disbanded',
    htmlContent: '<p>' + escapeHtml(team) + ' for ' + escapeHtml(event) +
      ' has been disbanded. Your registration has been released.</p>'
  })));
  return results.filter(result => result.status === 'rejected').length;
}

module.exports = { send, invitation, notifyDisbanded };
