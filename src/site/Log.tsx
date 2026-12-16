import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { CASES, dayName, dose, LAST, mean } from './days';

/** What Helped's idea in one picture: what you took on top, how you felt below, on the same days. Drag to compare the weeks around any day. */
export default function Log({ active }: { active: boolean }) {
  const [n, setN] = useState(0), c = CASES[n], [day, setDay] = useState(CASES[0].steps[1][0]);
  const box = useRef<HTMLDivElement>(null), [{ w, h }, setSize] = useState({ w: 600, h: 300 });
  useEffect(() => { const ro = new ResizeObserver(([e]) => { const r = e.contentRect; if (r.width && r.height) setSize({ w: r.width, h: r.height }); }); ro.observe(box.current!); return () => ro.disconnect(); }, []);
  const choose = (i: number) => { setN(i); setDay(CASES[i].steps[1][0]); };
  const small = h < 190, foot = small ? 18 : 26, gap = small ? 10 : 22, top = small ? 14 : 24, upper = (h - foot - gap - top) * 0.34, lowTop = top + upper + gap, low = h - foot - lowTop;
  const X = (d: number) => (d / LAST) * w, most = Math.max(...c.steps.map((s) => s[1])), D = (v: number) => top + upper - (v / most) * upper, Y = (v: number) => lowTop + low - (Math.max(0, Math.min(9, v)) / 9) * low;
  const pick = (e: PointerEvent<HTMLDivElement>) => { const r = box.current!.getBoundingClientRect(); setDay(Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * LAST)); };
  const edge = c.steps.map(([d, v], i) => `${i ? 'L' : 'M'}${X(d).toFixed(1)} ${D(v).toFixed(1)}H${X(c.steps[i + 1]?.[0] ?? LAST).toFixed(1)}`).join('');
  const a = Math.max(0, X(day - 14)), b = Math.min(w, X(day + 14)), was = day ? dose(c, day - 1) : null, now = dose(c, day);
  const rows = [{ name: c.item, color: c.color, from: was === null ? null : `${was}`, to: `${now}${c.unit && ` ${c.unit}`}`, dose: true }, ...c.feels.map((f) => { const x = mean(f.days, day - 14, day), y = mean(f.days, day, day + 14); return { name: f.name, color: f.color, dose: false, from: x === null || y === null ? null : x.toFixed(1), to: y === null ? '' : y.toFixed(1) }; })];
  return (
    <div className="log" aria-hidden={!active}>
      <div className="log-tabs" role="group" aria-label="Choose an example">{CASES.map((x, i) => <button key={x.tab} tabIndex={active ? 0 : -1} aria-pressed={i === n} onClick={() => choose(i)}>{x.tab}</button>)}</div>
      <p className="log-top"><b><em className="wide">Two weeks before</em><em className="slim">Before</em> and after {dayName(day)}</b><span>Made-up data</span></p>
      <div className="log-chart" ref={box} onPointerMove={(e) => { if (e.pointerType !== 'touch' || e.buttons) pick(e); }} onPointerDown={pick}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden>
          <rect className="before" x={a} width={Math.max(0, X(day) - a)} y={0} height={h - foot} /><rect className="after" x={X(day)} width={Math.max(0, b - X(day))} y={0} height={h - foot} />
          {[0, 3, 6, 9].map((v) => <line key={v} className="rule" x1={0} x2={w} y1={Y(v)} y2={Y(v)} />)}
          <g key={n} className="draw">
            <path d={`${edge}V${D(0)}H0Z`} fill={c.color} opacity=".2" /><path d={edge} fill="none" stroke={c.color} strokeWidth={small ? 2 : 3} />
            {c.feels.map((f) => <g key={f.name} style={{ '--k': f.color } as CSSProperties}>{!small && f.days.map((v, d) => <circle key={d} cx={X(d)} cy={Y(v)} r={2.2} className="dot" />)}<path className="curve" d={f.line.map((v, d) => `${d ? 'L' : 'M'}${X(d).toFixed(1)} ${Y(v).toFixed(1)}`).join('')} /></g>)}
            {c.steps.map(([d, v], i) => { const room = X(c.steps[i + 1]?.[0] ?? LAST) - X(d); return room > 26 && <text key={d} x={X(d) + (i ? 6 : 0)} y={D(v) - 6}>{v}</text>; })}
          </g>
          <line x1={X(day)} x2={X(day)} y1={0} y2={h - foot} className="now" />
          {c.feels.map((f) => <circle key={f.name} cx={X(day)} cy={Y(f.line[day])} r={small ? 4 : 6} fill={f.color} stroke="#f4fafa" strokeWidth={2} />)}
          {[0, 30, 61, LAST].map((d, i) => <text key={d} className="when-x" x={X(d)} y={h - 4} textAnchor={i === 0 ? 'start' : i === 3 ? 'end' : 'middle'}>{dayName(d)}</text>)}
        </svg>
        <input type="range" min={0} max={LAST} value={day} tabIndex={active ? 0 : -1} onChange={(e) => setDay(+e.target.value)} aria-label="Move the marker" aria-valuetext={dayName(day)} />
      </div>
      <div className="log-rows">{rows.map((r) => <p key={r.name}><i style={{ background: r.color }} />{r.name}<b>{r.dose ? <>{r.from !== null && r.from !== String(now) && `${r.from} → `}{r.to}<span className="long"> a day</span></> : r.from !== null ? `${r.from} → ${r.to}` : <>Too few<span className="long"> ratings</span></>}</b></p>)}</div>
      <p className="log-end">{c.end}</p>
    </div>
  );
}
