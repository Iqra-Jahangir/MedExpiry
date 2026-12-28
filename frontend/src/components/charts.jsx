import { useState } from 'react';
import { barHeights, dayMonth, donutArcs, meterOn, niceMax, percentages, weekdayShort } from '../utils/chart';

/** Tiny bar glyph on a stat card, drawn from real numbers (e.g. the next six months of expiries). */
export function MiniBars({ values }) {
  const h = barHeights(values);
  const top = h.indexOf(Math.max(...h));
  return <div className="stat-bars" aria-hidden="true">{h.map((x, i) => <i key={i} className={i === top ? 'peak' : ''} style={{ height: `${x}%` }} />)}</div>;
}

/** Five-step meter: how large a share of the cabinet this is. */
export function MiniMeter({ share }) {
  const on = meterOn(share);
  return <div className="stat-bars meter" aria-hidden="true">{[30, 45, 60, 78, 100].map((x, i) => <i key={i} className={i < on ? 'peak' : ''} style={{ height: `${x}%` }} />)}</div>;
}

/**
 * Donut with a percentage bubble on each slice, like a clean pharmacy report.
 * segments: [{ label, value, color }]. Keeps a text legend so colour is never the only signal.
 */
export function DonutChart({ segments, centerLabel, centerValue }) {
  const size = 250, r = 84, sw = 26, c = size / 2;
  const values = segments.map((s) => s.value);
  const total = values.reduce((a, b) => a + b, 0);
  const arcs = donutArcs(values, r, 6, sw);
  const pct = percentages(values);
  const summary = segments.map((s, i) => `${s.label}: ${s.value} (${pct[i]}%)`).join(', ');
  return (
    <div className="donut">
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${centerLabel}: ${centerValue}. ${summary}`}>
        <circle cx={c} cy={c} r={r} fill="none" stroke="rgba(15,76,69,.07)" strokeWidth={sw} />
        {total > 0 && arcs.map((a, i) => a.value > 0 && (
          <circle key={i} cx={c} cy={c} r={r} fill="none" stroke={segments[i].color} strokeWidth={sw} strokeLinecap="round"
            strokeDasharray={a.dash} strokeDashoffset={a.offset} transform={`rotate(-90 ${c} ${c})`} />
        ))}
        {total > 0 && arcs.map((a, i) => a.show && (() => {
          const rad = (a.midAngle * Math.PI) / 180;
          const x = c + r * Math.cos(rad), y = c + r * Math.sin(rad);
          return <g key={`b${i}`}><circle cx={x} cy={y} r="17" fill="#fff" stroke="rgba(15,76,69,.12)" /><text x={x} y={y + 4} textAnchor="middle" className="donut-pct">{pct[i]}%</text></g>;
        })())}
        <text x={c} y={c - 4} textAnchor="middle" className="donut-cap">{centerLabel}</text>
        <text x={c} y={c + 30} textAnchor="middle" className="donut-num">{centerValue}</text>
      </svg>
      <ul className="legend">
        {segments.map((s, i) => <li key={s.label}><span className="dot" style={{ background: s.color }} />{s.label} <b>{s.value}</b></li>)}
      </ul>
    </div>
  );
}

/** Rounded pill bars with a hover/focus tooltip. data: [{ date: 'YYYY-MM-DD', value }]. */
export function PillBars({ data, unit = 'dose' }) {
  const [active, setActive] = useState(null);
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const palette = ['lime', 'lav', 'teal', 'blush', 'amber'];
  const ticks = [max, (max * 3) / 4, max / 2, max / 4, 0];
  return (
    <div className="pillchart">
      <div className="yaxis" aria-hidden="true">{ticks.map((t, i) => <span key={i}>{t}</span>)}</div>
      <div className="pillbars" onMouseLeave={() => setActive(null)}>
        {data.map((d, i) => {
          const pct = (d.value / max) * 100;
          const label = `${d.value} ${unit}${d.value === 1 ? '' : 's'} on ${dayMonth(d.date)}`;
          return (
            <div className={`pillcol ${active === i ? 'on' : ''}`} key={d.date} tabIndex={0} role="img" aria-label={label}
              onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)}>
              {active === i && <div className="tip" aria-hidden="true"><small>{dayMonth(d.date)}</small><b>{d.value} {unit}{d.value === 1 ? '' : 's'}</b></div>}
              <div className="pilltrack">
                <div className={`pillfill ${palette[i % palette.length]}`} style={{ height: `${Math.max(d.value > 0 ? 6 : 0, pct)}%` }}>{d.value > 0 && <span className="knob" />}</div>
              </div>
              <span className="xlabel" aria-hidden="true"><span className="full">{weekdayShort(d.date)}</span><span className="short">{weekdayShort(d.date).charAt(0)}</span></span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
