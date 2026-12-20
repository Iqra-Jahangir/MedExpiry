export type DigestType = 'EXPIRED' | 'EXPIRING' | 'LOW_STOCK';
export interface DigestLine { type: DigestType; message: string }

const MAX_LINES = 30;
const SECTIONS: { type: DigestType; title: string; colour: string }[] = [
  { type: 'EXPIRED', title: 'Expired: dispose of safely', colour: '#b42318' },
  { type: 'EXPIRING', title: 'Expiring soon', colour: '#b54708' },
  { type: 'LOW_STOCK', title: 'Running low', colour: '#175cd3' },
];

/** Medicine names are typed by users, so they must never be put into HTML unescaped. */
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function buildDigest(opts: { name: string; lines: DigestLine[]; appUrl: string }) {
  const { name, appUrl } = opts;
  const lines = opts.lines.slice(0, MAX_LINES);
  const hidden = opts.lines.length - lines.length;
  const count = (t: DigestType) => opts.lines.filter((l) => l.type === t).length;
  const parts = [
    count('EXPIRED') && `${count('EXPIRED')} expired`,
    count('EXPIRING') && `${count('EXPIRING')} expiring soon`,
    count('LOW_STOCK') && `${count('LOW_STOCK')} running low`,
  ].filter(Boolean);
  const subject = parts.length ? `MedExpiry: ${parts.join(', ')}` : 'MedExpiry: all clear, nothing needs attention';
  const link = `${appUrl.replace(/\/$/, '')}/alerts`;
  const first = name.split(' ')[0] || 'there';

  const textBody = SECTIONS.map((s) => {
    const items = lines.filter((l) => l.type === s.type);
    return items.length ? `${s.title}\n${items.map((i) => `  - ${i.message}`).join('\n')}` : '';
  }).filter(Boolean).join('\n\n');
  const text = [`Hi ${first},`, '', parts.length ? 'Here is what needs attention in your medicine cabinet:' : 'Nothing needs attention right now.', '',
    textBody, hidden > 0 ? `\n...and ${hidden} more in the app.` : '', '', `Open MedExpiry: ${link}`, '',
    'You get this email because daily reminders are on. Turn them off in My profile.', 'This is a reminder tool, not medical advice. When unsure, ask a pharmacist.']
    .filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');

  const htmlSections = SECTIONS.map((s) => {
    const items = lines.filter((l) => l.type === s.type);
    if (!items.length) return '';
    return `<h3 style="margin:18px 0 6px;color:${s.colour};font-size:16px">${esc(s.title)}</h3><ul style="margin:0;padding-left:20px">${items.map((i) => `<li style="margin:4px 0">${esc(i.message)}</li>`).join('')}</ul>`;
  }).join('');
  const html = `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:auto;color:#1d2939;line-height:1.5">
<h2 style="margin:0 0 8px;color:#0f766e">💊 MedExpiry</h2>
<p>Hi ${esc(first)},</p>
<p>${parts.length ? 'Here is what needs attention in your medicine cabinet:' : 'Nothing needs attention right now.'}</p>
${htmlSections}${hidden > 0 ? `<p style="color:#667085">...and ${hidden} more in the app.</p>` : ''}
<p style="margin:24px 0"><a href="${esc(link)}" style="background:#0f766e;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Open MedExpiry</a></p>
<p style="color:#667085;font-size:13px">You get this email because daily reminders are on. Turn them off in My profile.<br>This is a reminder tool, not medical advice. When unsure, ask a pharmacist.</p></div>`;
  return { subject, text, html };
}
