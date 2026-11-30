// "Tare the scale": one seeded run of The Noise Problem's live experiment, read a day at a time,
// raw and then tared (CUPED-adjusted). Every word, bar and table cell the section shows comes from
// these pure helpers, so the build's first render and every later one in the browser match.
import { LIVE_EXPERIMENT_DEFAULTS, TARE_SEED } from "./cuped-defaults";
import type { CupedExperimentConfig } from "./cuped-experiment";
import { buildRunReadings, excludesZero, intervalWidth, type DayReading, type Reading, type RunReadings } from "./cuped-readings";

export const TARE_CONFIG: CupedExperimentConfig = { ...LIVE_EXPERIMENT_DEFAULTS, seed: TARE_SEED };

export const tareReadings = (): RunReadings => buildRunReadings(TARE_CONFIG);

export type Side = "raw" | "cuped";
export const SIDE_LABEL: Record<Side, string> = { raw: "Raw", cuped: "Tared (CUPED)" };

/** A number with a true minus sign, and no "−0.00". */
export function num(v: number, digits = 2): string {
	const s = Math.abs(v).toFixed(digits);
	return v < 0 && Number(s) !== 0 ? `−${s}` : s;
}

/** A signed lift: "+3.17", "−0.06". */
export function signed(v: number, digits = 2): string {
	const s = num(v, digits);
	return v > 0 && Number(Math.abs(v).toFixed(digits)) !== 0 ? `+${s}` : s;
}

export const formatP = (p: number) => (p < 0.001 ? "< 0.001" : p.toFixed(3));

const visitorsText = (n: number) => n.toLocaleString("en-US");

/** The days (1-based) on which this side's interval leaves out zero. */
export const clearDays = (days: DayReading[], side: Side) => days.filter((d) => excludesZero(d[side])).map((d) => d.day);

export const firstClearDay = (days: DayReading[], side: Side): number | null => clearDays(days, side)[0] ?? null;

/** Days the interval covered zero again after having left it out on an earlier day. */
export function slipDays(days: DayReading[], side: Side): number[] {
	const first = firstClearDay(days, side);
	return first === null ? [] : days.filter((d) => d.day > first && !excludesZero(d[side])).map((d) => d.day);
}

/**
 * The day from which this side's interval stays clear of zero through the last day given, or null
 * if it ends covering zero. Only knowable in hindsight, once those days are in.
 */
export function clearForGoodFrom(days: DayReading[], side: Side): number | null {
	let from: number | null = null;
	for (const d of days) from = excludesZero(d[side]) ? (from ?? d.day) : null;
	return from;
}

/** Tared width over raw width, the smallest and largest across the run's days. */
export function widthRatioRange(days: DayReading[]): { min: number; max: number } {
	const ratios = days.map((d) => intervalWidth(d.cuped) / intervalWidth(d.raw));
	return { min: Math.min(...ratios), max: Math.max(...ratios) };
}

/** How much narrower the tared interval is than the raw one, as a whole percent. */
export const narrowerPct = (d: DayReading) => Math.round((1 - intervalWidth(d.cuped) / intervalWidth(d.raw)) * 100);

function dayList(days: number[]): string {
	if (days.length === 1) return `day ${days[0]}`;
	return `days ${days.slice(0, -1).join(", ")} and ${days[days.length - 1]}`;
}

/** One side's whole-run story, e.g. "first left out zero on day 5, covered it again on days 6 and 7, and stayed clear from day 8 on". */
export function historyText(days: DayReading[], side: Side): string {
	const first = firstClearDay(days, side);
	if (first === null) return "never left out zero";
	const slips = slipDays(days, side);
	const good = clearForGoodFrom(days, side);
	if (!slips.length) return `first left out zero on day ${first} and never covered it again`;
	const end = good === null ? "and ended the run covering it" : `and stayed clear from day ${good} on`;
	return `first left out zero on day ${first}, covered it again on ${dayList(slips)}, ${end}`;
}

export interface DayView {
	eyebrow: string;
	side: Side;
	sideLabel: string;
	liftText: string;
	verdict: string;
	intervalText: string;
	/** Tared only: the same visitors' raw reading, and how much taring narrowed it. */
	compare: string | null;
	/** Tared only: what taring changed about the call today. */
	contrast: string | null;
	/** Last day only: each side's whole-run history. */
	summary: string | null;
	nextLabel: string;
	chartLabel: string;
}

const intervalText = (r: Reading) => `95% interval ${num(r.low)} to ${num(r.high)} · width ${num(intervalWidth(r))} · p = ${formatP(r.p)}`;

export function describeDay(readings: RunReadings, index: number, tared: boolean): DayView {
	const { days } = readings;
	const d = days[index];
	const side: Side = tared ? "cuped" : "raw";
	const r = d[side];
	const clear = excludesZero(r);
	const rawClear = excludesZero(d.raw);
	const last = index === days.length - 1;

	let contrast: string | null = null;
	if (tared) {
		if (clear && !rawClear) contrast = "The raw reading can't call it today. The tared one, from the same visitors, already can.";
		else if (!clear && rawClear) contrast = "The raw reading leaves out zero today and the tared one doesn't: taring narrows the interval, and it can move the estimate too.";
		else if (clear) contrast = "Both readings leave out zero today; the tared one with a tighter interval.";
		else contrast = "Neither reading leaves out zero yet.";
	}

	const summary = last
		? `Over all ${days.length} days, the raw interval ${historyText(days, "raw")}.` +
			(tared ? ` The tared interval ${historyText(days, "cuped")}.` : "")
		: null;

	const today = tared
		? `raw ${num(d.raw.low)} to ${num(d.raw.high)}, tared ${num(d.cuped.low)} to ${num(d.cuped.high)}`
		: `raw ${num(d.raw.low)} to ${num(d.raw.high)}`;

	return {
		eyebrow: `Day ${d.day} of ${days.length} · ${visitorsText(d.visitors)} visitors`,
		side,
		sideLabel: SIDE_LABEL[side],
		liftText: signed(r.lift),
		verdict: clear ? "Leaves out zero: B is ahead at the 5% level." : "Covers zero: too close to call.",
		intervalText: intervalText(r),
		compare: tared
			? `Untared, the same visitors read ${signed(d.raw.lift)} (${num(d.raw.low)} to ${num(d.raw.high)}, p = ${formatP(d.raw.p)}). ` +
				`Taring narrowed the interval by ${narrowerPct(d)}%, from ${num(intervalWidth(d.raw))} to ${num(intervalWidth(d.cuped))} points.`
			: null,
		contrast,
		summary,
		nextLabel: last ? "Start over ↺" : "Next day →",
		chartLabel:
			`Measured lift of B over A with 95% intervals, days 1 to ${d.day}${tared ? ", raw and tared" : ", raw only"}, on an axis from ` +
			`${num(-readings.axisMax, 0)} to +${readings.axisMax} points. Today: ${today}. Zero means no difference; the true lift is ${signed(readings.trueLift, 0)}.`,
	};
}

/** Position on the shared lift axis, 0 to 100 (percent of the plot's width). */
export const axisPct = (readings: RunReadings, v: number) => {
	const m = readings.axisMax;
	return Math.round(((Math.max(-m, Math.min(m, v)) + m) / (2 * m)) * 10000) / 100;
};

export function axisTicks(readings: RunReadings): number[] {
	const ticks: number[] = [];
	for (let v = -readings.axisMax; v <= readings.axisMax; v += readings.tickStep) ticks.push(v);
	return ticks;
}

const ROW = "grid grid-cols-[3.25rem_minmax(0,1fr)_2rem_2rem] items-center gap-x-1.5";
// The plot area, inset so the end labels (−12, +12) stay inside their column.
const PLOT = "absolute inset-y-0 inset-x-3";
// Raw: a hatched outline; tared: the page's season ring, solid. Row position and the legend also
// tell them apart, so color never carries the meaning alone.
const RAW_FILL = "background:repeating-linear-gradient(135deg,var(--color-ink) 0 1.5px,var(--color-paper) 1.5px 4.5px)";

function bar(readings: RunReadings, r: Reading, side: Side): string {
	const left = axisPct(readings, r.low);
	const width = Math.max(0.6, Math.round((axisPct(readings, r.high) - left) * 100) / 100);
	const top = side === "raw" ? 3 : 13;
	const fill = side === "raw" ? ` style="left:${left}%;width:${width}%;top:${top}px;${RAW_FILL}"` : ` style="left:${left}%;width:${width}%;top:${top}px"`;
	const cls = side === "raw" ? "" : " bg-season-ring";
	return (
		`<span class="absolute h-[8px] rounded-[2px] border-2 border-ink${cls}"${fill}></span>` +
		`<span class="absolute h-[12px] w-[3px] -translate-x-1/2 bg-ink" style="left:${axisPct(readings, r.lift)}%;top:${top - 2}px"></span>`
	);
}

function mark(clear: boolean, shown: boolean): string {
	if (!shown) return `<span></span>`;
	return clear ? `<span class="text-center text-[15px] font-bold leading-none">✓</span>` : `<span class="text-center text-ink-soft">·</span>`;
}

/** The interval chart: one row per day, raw above tared, on one shared lift axis. Days after `index` are empty. */
export function chartHtml(readings: RunReadings, index: number, tared: boolean): string {
	const ticks = axisTicks(readings);
	const zero = axisPct(readings, 0);
	const truth = axisPct(readings, readings.trueLift);
	const lines =
		ticks
			.filter((v) => v !== 0)
			.map((v) => `<span class="absolute inset-y-0 w-px bg-ink/15" style="left:${axisPct(readings, v)}%"></span>`)
			.join("") +
		`<span class="absolute inset-y-0 w-[2px] -translate-x-1/2 bg-ink" style="left:${zero}%"></span>` +
		`<span class="absolute inset-y-0 -translate-x-1/2 border-l-2 border-dashed border-ink" style="left:${truth}%"></span>`;

	const head =
		`<div class="${ROW} pb-1 font-mono text-[9px] uppercase leading-none">` +
		`<span>Day</span>` +
		`<span class="relative h-3"><span class="${PLOT}">${ticks
			.map((v) => `<span class="absolute -translate-x-1/2 whitespace-nowrap" style="left:${axisPct(readings, v)}%">${v > 0 ? `+${v}` : num(v, 0)}</span>`)
			.join("")}</span></span>` +
		`<span class="text-center">Raw</span><span class="text-center${tared ? "" : " text-ink-soft"}">Tare</span></div>`;

	const rows = readings.days
		.map((d, i) => {
			const shown = i <= index;
			const current = i === index;
			const label = `<span class="font-mono text-[9px] uppercase leading-none${current ? " font-bold" : shown ? "" : " text-ink-soft/60"}">${current ? "▸ " : ""}Day ${d.day}</span>`;
			const marks = shown ? bar(readings, d.raw, "raw") + (tared ? bar(readings, d.cuped, "cuped") : "") : "";
			return (
				`<div class="${ROW}${current ? " rounded-md bg-grey" : ""}">` +
				label +
				`<span class="relative block h-[24px]"><span class="${PLOT}">${lines}${marks}</span></span>` +
				mark(excludesZero(d.raw), shown) +
				mark(excludesZero(d.cuped), shown && tared) +
				`</div>`
			);
		})
		.join("");

	const truthLabel = `<div class="${ROW} pt-1 font-mono text-[9px] uppercase leading-none"><span></span><span class="relative h-3"><span class="${PLOT}"><span class="absolute -translate-x-1/2 whitespace-nowrap" style="left:${truth}%">true ${signed(readings.trueLift, 0)}</span></span></span><span></span><span></span></div>`;

	return `<div aria-hidden="true">${head}${rows}${truthLabel}</div>`;
}

/** The same readings as a table, days 1 to index + 1; the tared columns appear once tared. */
export function tableHtml(readings: RunReadings, index: number, tared: boolean): string {
	const th = (t: string) => `<th class="py-2 pr-4">${t}</th>`;
	const td = (t: string, extra = "") => `<td class="py-2 pr-4 font-mono${extra}">${t}</td>`;
	const cells = (r: Reading) => td(signed(r.lift)) + td(`${num(r.low)} to ${num(r.high)}`) + td(formatP(r.p)) + td(excludesZero(r) ? "yes" : "no");
	return (
		`<table class="w-full ${tared ? "min-w-[52rem]" : "min-w-[30rem]"} border-collapse text-left text-sm">` +
		`<caption class="sr-only">Measured lift of B over A with its 95% interval, days 1 to ${index + 1}${tared ? ", raw and tared" : ", raw"}</caption>` +
		`<thead><tr class="border-b border-line font-mono text-xs uppercase tracking-wide text-ink-soft">` +
		th("Day") +
		th("Visitors") +
		th("Raw lift") +
		th("Raw 95% interval") +
		th("Raw p") +
		th("Leaves out 0") +
		(tared ? th("Tared lift") + th("Tared 95% interval") + th("Tared p") + th("Leaves out 0") + th("Narrower by") : "") +
		`</tr></thead><tbody>` +
		readings.days
			.slice(0, index + 1)
			.map(
				(d) =>
					`<tr class="border-b border-line/60">` +
					td(String(d.day)) +
					td(visitorsText(d.visitors)) +
					cells(d.raw) +
					(tared ? cells(d.cuped) + td(`${narrowerPct(d)}%`) : "") +
					`</tr>`,
			)
			.join("") +
		`</tbody></table>`
	);
}
