// Words, chart and table for "Would you have stopped?", shared by the build-time HTML and the
// client script that updates it, so the first render and every later one say the same thing.
// Pure string builders: no DOM, unit tested in tests/stats-sim/peek-replay-view.test.ts.

/** What the client needs per run: its seed and its daily p-values, day 1 first. */
export interface ReplayRunData {
	seed: number;
	p: number[];
}

export interface ReplayState {
	/** 0-based run in the fixed list. */
	index: number;
	/** The latest daily peek on screen, 1-based. */
	day: number;
	/** The day the reader stopped and shipped, if they did. */
	shipped: number | null;
	/** The truth is showing (the run is over). */
	revealed: boolean;
}

/** One run's outcome once revealed: the day the reader shipped, or null if they never did. */
export type Outcome = number | null;

export interface ReplaySettings {
	alpha: number;
	days: number;
	/** Bottom of the chart's log axis. */
	pMin: number;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** "0.032", or "<0.001" under the axis floor. */
export function formatP(p: number): string {
	return p < 0.001 ? "<0.001" : p.toFixed(3);
}

export const pct = (x: number) => `${(Math.round(x * 1000) / 10).toFixed(1).replace(/\.0$/, "")}%`;

/** First day p is under alpha: where a peeker who ships at the first dip stops. */
export function firstDip(p: number[], alpha: number): number | null {
	const i = p.findIndex((v) => v < alpha);
	return i < 0 ? null : i + 1;
}

/** Shipping is allowed on a day whose p is under alpha, before the truth is out. */
export function canShip(run: ReplayRunData, state: ReplayState, s: ReplaySettings): boolean {
	return !state.revealed && state.shipped === null && run.p[state.day - 1] < s.alpha;
}

export interface StatusWords {
	eyebrow: string;
	p: string;
	/** Plain words for today's number, never color alone. */
	chip: string;
	under: boolean;
	/** What the reader can do now, or what they did. */
	prompt: string;
}

export function describeDay(run: ReplayRunData, state: ReplayState, total: number, s: ReplaySettings): StatusWords {
	const p = run.p[state.day - 1];
	const under = p < s.alpha;
	const a = String(s.alpha);
	let prompt: string;
	if (state.shipped !== null) prompt = `You stopped on day ${state.shipped} and shipped.`;
	else if (state.revealed) prompt = `You stopped watching on day ${state.day} without shipping.`;
	else if (state.day === s.days) prompt = under ? `Day ${s.days} is the planned end, and p is under ${a}: ship, or reveal.` : `Day ${s.days} is the planned end. Reveal to see what was going on.`;
	else if (under) prompt = `p just went under ${a}. Ship now, or keep the test running?`;
	else prompt = `No winner yet. Check again tomorrow, or reveal.`;
	return {
		eyebrow: `Run ${state.index + 1} of ${total} · seed ${run.seed}`,
		p: formatP(p),
		chip: under ? `Under ${a}: a "winner"` : `Over ${a}: no winner`,
		under,
		prompt,
	};
}

export interface RevealWords {
	truth: string;
	you: string;
	planned: string;
}

export function describeReveal(run: ReplayRunData, state: ReplayState, s: ReplaySettings): RevealWords {
	const a = String(s.alpha);
	const dip = firstDip(run.p, s.alpha);
	const end = run.p[s.days - 1];
	let low = 0;
	run.p.forEach((v, i) => {
		if (v < run.p[low]) low = i;
	});
	let you: string;
	if (state.shipped !== null) {
		you = `You shipped on day ${state.shipped} at p = ${formatP(run.p[state.shipped - 1])}: a false positive, a launch of a change that did nothing.`;
	} else if (dip !== null && dip <= state.day) {
		you = `You held on through the dip on day ${dip} (p = ${formatP(run.p[dip - 1])}). Someone peeking daily and shipping at the first dip would have launched a change that did nothing.`;
	} else if (dip !== null) {
		you = `You stopped watching on day ${state.day}, before any dip. Someone who kept checking daily would have shipped on day ${dip} (p = ${formatP(run.p[dip - 1])}), a change that did nothing.`;
	} else {
		you = `p never went under ${a} in ${s.days} days (lowest ${formatP(run.p[low])}, day ${low + 1}). Nothing tempted a daily peeker this time.`;
	}
	const planned =
		end < s.alpha
			? `Day ${s.days}, the planned end: p = ${formatP(end)}, under ${a}. Even one planned look calls a winner ${pct(s.alpha)} of the time when nothing changed, and this run is one of those.`
			: `Day ${s.days}, the planned end: p = ${formatP(end)}. Checked once, as planned, this test says no winner, which is the truth.`;
	return {
		truth: "The truth: A and B were identical. Both arms had the same spend rate and the same average spend; every move in p was noise.",
		you,
		planned,
	};
}

export interface Tally {
	/** Runs revealed so far. */
	revealed: number;
	/** Of those, runs the reader shipped. */
	youShipped: number;
	/** Of those, runs a daily peeker who ships at the first dip would have shipped. */
	peekShipped: number;
	/** Of those, runs under alpha on the planned last day. */
	plannedShipped: number;
}

/** Tally the revealed runs; `outcomes[i]` is undefined for a run not revealed yet. */
export function tally(runs: ReplayRunData[], outcomes: (Outcome | undefined)[], s: ReplaySettings): Tally {
	const t: Tally = { revealed: 0, youShipped: 0, peekShipped: 0, plannedShipped: 0 };
	runs.forEach((r, i) => {
		const o = outcomes[i];
		if (o === undefined) return;
		t.revealed++;
		if (o !== null) t.youShipped++;
		if (firstDip(r.p, s.alpha) !== null) t.peekShipped++;
		if (r.p[s.days - 1] < s.alpha) t.plannedShipped++;
	});
	return t;
}

export function tallyWords(t: Tally, total: number): string {
	if (t.revealed === 0) return `Reveal a run to start the tally. Runs go in order, seeds 1 to ${total}, none skipped.`;
	const of = `${t.revealed} run${t.revealed === 1 ? "" : "s"} revealed`;
	const you =
		t.youShipped === 0 ? "you shipped none" : t.youShipped === 1 ? "you shipped 1, a change that did nothing" : `you shipped ${t.youShipped}, every one a change that did nothing`;
	return `${of} of ${total}: ${you}. Peeking daily and shipping at the first dip would have shipped ${t.peekShipped}; checking once on the planned day, ${t.plannedShipped}.`;
}

// Chart geometry, in SVG user units (the client draws at the box's real width).
// Two label rows above the plot: the planned end on the first, the reader's stop or first dip on the second.
const M = { l: 46, r: 14, t: 42, b: 30 };
const Y_TICKS = [1, 0.5, 0.2, 0.1, 0.05, 0.01, 0.001];

function scales(width: number, height: number, s: ReplaySettings) {
	const iw = width - M.l - M.r;
	const ih = height - M.t - M.b;
	const lo = Math.log10(s.pMin);
	return {
		x: (day: number) => M.l + ((day - 1) / (s.days - 1)) * iw,
		y: (p: number) => M.t + (Math.log10(Math.max(p, s.pMin)) / lo) * ih,
	};
}

/**
 * The p-value line over the days on screen, on a log axis (1 at the top, pMin at the bottom), with
 * the alpha line, the ship zone under it, and the planned end. Days at or over alpha are open
 * circles and days under it are filled diamonds, so the reading never rests on color. Once
 * revealed, the rest of the run is drawn dashed, with where the reader shipped and the first dip.
 */
export function chartSvg(run: ReplayRunData, state: ReplayState, s: ReplaySettings, width = 640, height = 280): string {
	const { x, y } = scales(width, height, s);
	const narrow = width < 460;
	const yA = y(s.alpha);
	const yBottom = y(s.pMin);
	const xEnd = x(s.days);
	const parts: string[] = [];

	// Ship zone and grid.
	parts.push(`<rect x="${M.l}" y="${yA.toFixed(1)}" width="${(xEnd - M.l).toFixed(1)}" height="${(yBottom - yA).toFixed(1)}" fill="#f0f0ef"/>`);
	// At the bottom of the zone, where no run in the set reaches, so it never sits on a point.
	parts.push(
		`<text x="${(xEnd - 6).toFixed(1)}" y="${(yBottom - 8).toFixed(1)}" text-anchor="end" font-size="11" font-family="var(--font-mono)" fill="#5c5e62">SHIP ZONE: p UNDER ${s.alpha}</text>`,
	);
	for (const t of Y_TICKS) {
		const yy = y(t).toFixed(1);
		const isA = t === s.alpha;
		if (!isA) parts.push(`<line x1="${M.l}" x2="${xEnd.toFixed(1)}" y1="${yy}" y2="${yy}" stroke="#dcdcdb" stroke-width="1"/>`);
		parts.push(
			`<text x="${M.l - 6}" y="${(+yy + 4).toFixed(1)}" text-anchor="end" font-size="11" font-family="var(--font-mono)" fill="#111"${isA ? ' font-weight="700"' : ""}>${t}</text>`,
		);
	}
	const dayTicks = narrow ? [1, 10, 20, s.days] : [1, 5, 10, 15, 20, 25, s.days];
	for (const d of dayTicks) {
		parts.push(
			`<text x="${x(d).toFixed(1)}" y="${(height - 10).toFixed(1)}" text-anchor="middle" font-size="11" font-family="var(--font-mono)" fill="#111">${d === 1 ? "DAY 1" : d}</text>`,
		);
	}
	parts.push(`<line x1="${M.l}" x2="${M.l}" y1="${M.t}" y2="${yBottom.toFixed(1)}" stroke="#111" stroke-width="2"/>`);
	parts.push(`<line x1="${M.l}" x2="${xEnd.toFixed(1)}" y1="${yBottom.toFixed(1)}" y2="${yBottom.toFixed(1)}" stroke="#111" stroke-width="2"/>`);
	// Planned end.
	parts.push(`<line x1="${xEnd.toFixed(1)}" x2="${xEnd.toFixed(1)}" y1="${M.t - 20}" y2="${yBottom.toFixed(1)}" stroke="#111" stroke-width="1.5" stroke-dasharray="2 3"/>`);
	parts.push(
		`<text x="${(xEnd - 4).toFixed(1)}" y="${M.t - 26}" text-anchor="end" font-size="11" font-family="var(--font-mono)" fill="#111">PLANNED END</text>`,
	);
	// Alpha line.
	parts.push(`<line x1="${M.l}" x2="${xEnd.toFixed(1)}" y1="${yA.toFixed(1)}" y2="${yA.toFixed(1)}" stroke="#111" stroke-width="2.5" stroke-dasharray="7 4"/>`);

	// The line: solid up to the day the reader stopped looking, dashed after (once revealed).
	const seen = state.shipped ?? state.day;
	const shown = state.revealed ? s.days : state.day;
	const pts = (from: number, to: number) =>
		run.p
			.slice(from - 1, to)
			.map((v, i) => `${x(from + i).toFixed(1)},${y(v).toFixed(1)}`)
			.join(" ");
	const line = "stroke:var(--season-ring-paper, #2a70c8)";
	if (shown > seen) parts.push(`<polyline points="${pts(seen, shown)}" fill="none" style="${line}" stroke-width="2" stroke-dasharray="5 4" opacity="0.75"/>`);
	parts.push(`<polyline points="${pts(1, Math.min(seen, shown))}" fill="none" style="${line}" stroke-width="3" stroke-linejoin="round"/>`);

	// Markers for the reader's stop and, once revealed, the first dip.
	const dip = firstDip(run.p, s.alpha);
	// Flag labels take the second row above the plot, clear of the line (which can start near p = 1):
	// to the right of their day when they fit, otherwise to the left.
	const flag = (day: number, label: string, solid: boolean) => {
		const xx = x(day);
		const textW = label.length * 7.7;
		const right = xx + 5 + textW <= xEnd;
		parts.push(
			`<line x1="${xx.toFixed(1)}" x2="${xx.toFixed(1)}" y1="${M.t - 18}" y2="${yBottom.toFixed(1)}" stroke="#111" stroke-width="${solid ? 2 : 1.5}"${solid ? "" : ' stroke-dasharray="2 2"'}/>`,
			`<text x="${(right ? xx + 5 : xx - 5).toFixed(1)}" y="${M.t - 8}" text-anchor="${right ? "start" : "end"}" font-size="11" font-weight="700" font-family="var(--font-mono)" fill="#111">${esc(label)}</text>`,
		);
	};
	if (state.shipped !== null) flag(state.shipped, narrow ? `SHIPPED · DAY ${state.shipped}` : `YOU SHIPPED · DAY ${state.shipped}`, true);
	else if (state.revealed && dip !== null) flag(dip, narrow ? `1ST DIP · DAY ${dip}` : `FIRST DIP · DAY ${dip}`, false);

	// Daily peeks.
	for (let d = 1; d <= shown; d++) {
		const v = run.p[d - 1];
		const cx = x(d);
		const cy = y(v);
		const after = d > seen;
		const r = d === state.day && !state.revealed ? 6 : 4;
		if (v < s.alpha) {
			parts.push(
				`<path d="M${cx.toFixed(1)} ${(cy - r - 1).toFixed(1)} L${(cx + r + 1).toFixed(1)} ${cy.toFixed(1)} L${cx.toFixed(1)} ${(cy + r + 1).toFixed(1)} L${(cx - r - 1).toFixed(1)} ${cy.toFixed(1)} Z" fill="#111" stroke="#111" stroke-width="1"${after ? ' opacity="0.6"' : ""}/>`,
			);
		} else {
			parts.push(
				`<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r}" fill="#fff" style="${line}" stroke-width="2"${after ? ' opacity="0.6"' : ""}/>`,
			);
		}
	}
	const label = `p-value by day for run ${state.index + 1}, days 1 to ${shown}, on a log scale with the ${s.alpha} line.`;
	return `<svg viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="${esc(label)}" class="block overflow-visible">${parts.join("")}</svg>`;
}

/** The same days as a table: one row per daily peek on screen. */
export function tableHtml(run: ReplayRunData, state: ReplayState, s: ReplaySettings): string {
	const shown = state.revealed ? s.days : state.day;
	const dip = firstDip(run.p, s.alpha);
	const rows = run.p.slice(0, shown).map((v, i) => {
		const d = i + 1;
		const notes: string[] = [];
		if (state.shipped === d) notes.push("You shipped");
		if (state.revealed && dip === d) notes.push("First dip");
		if (d === s.days) notes.push("Planned end");
		if (state.revealed && d > (state.shipped ?? state.day)) notes.push("After you stopped");
		return `<tr class="border-b border-ink/20"><td class="py-1.5 pr-4 font-mono">${d}</td><td class="py-1.5 pr-4 font-mono">${formatP(v)}</td><td class="py-1.5 pr-4">${v < s.alpha ? "Yes" : "No"}</td><td class="py-1.5">${notes.join(", ")}</td></tr>`;
	});
	return `<table class="w-full text-left text-sm"><caption class="sr-only">Run ${state.index + 1} (seed ${run.seed}), daily p-values</caption><thead><tr class="border-b-2 border-ink"><th class="py-1.5 pr-4">Day</th><th class="py-1.5 pr-4">p-value</th><th class="py-1.5 pr-4">Under ${s.alpha}?</th><th class="py-1.5">Note</th></tr></thead><tbody>${rows.join("")}</tbody></table>`;
}

/**
 * One cell per run, in order: what a daily peeker would have done, once that run is revealed.
 * The symbol and words carry the meaning; the season fill only repeats it.
 */
export function stripHtml(runs: ReplayRunData[], outcomes: (Outcome | undefined)[], current: number, s: ReplaySettings): string {
	return runs
		.map((r, i) => {
			const o = outcomes[i];
			const cur = i === current ? ' aria-current="true"' : "";
			const ring = i === current ? "border-[3px]" : "border-2";
			const cell = "flex flex-col items-center gap-0.5 rounded-lg border-ink px-1 py-1.5 text-center";
			if (o === undefined) {
				return `<li${cur} aria-label="Run ${i + 1}: not revealed yet" class="${cell} ${ring} bg-grey"><span class="font-mono text-[9px]">RUN ${i + 1}</span><span class="font-anton text-[15px] leading-none">?</span><span class="font-mono text-[9px]">&nbsp;</span></li>`;
			}
			const dip = firstDip(r.p, s.alpha);
			const youWords = o !== null ? `you shipped on day ${o}` : "you didn't ship";
			const you = `<span class="font-mono text-[9px]">YOU: ${o !== null ? `D${o}` : "HELD"}</span>`;
			if (dip === null) {
				return `<li${cur} aria-label="Run ${i + 1}: p never went under ${s.alpha}, so a daily peeker ships nothing; ${youWords}." class="${cell} ${ring} bg-paper"><span class="font-mono text-[9px]">RUN ${i + 1}</span><span class="font-anton text-[15px] leading-none">○ NONE</span>${you}</li>`;
			}
			return `<li${cur} aria-label="Run ${i + 1}: a daily peeker ships on day ${dip}; ${youWords}." class="${cell} ${ring} text-paper" style="background:var(--season-ring-paper, #2a70c8)"><span class="font-mono text-[9px]">RUN ${i + 1}</span><span class="font-anton text-[15px] leading-none">✗ D${dip}</span>${you}</li>`;
		})
		.join("");
}
