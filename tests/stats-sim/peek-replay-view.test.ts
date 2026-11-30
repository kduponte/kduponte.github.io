import { describe, expect, it } from "vitest";
import { buildPeekReplay } from "../../src/lib/stats-sim/peek-replay";
import {
	canShip,
	chartSvg,
	describeDay,
	describeReveal,
	firstDip,
	formatP,
	stripHtml,
	tableHtml,
	tally,
	tallyWords,
	type ReplayRunData,
	type ReplaySettings,
	type ReplayState,
} from "../../src/lib/stats-sim/peek-replay-view";

const s: ReplaySettings = { alpha: 0.05, days: 30, pMin: 0.001 };
const data = buildPeekReplay({ studyTrials: 40 });
const runs: ReplayRunData[] = data.runs.map((r) => ({ seed: r.seed, p: r.p }));
const at = (over: Partial<ReplayState> = {}): ReplayState => ({ index: 0, day: 1, shipped: null, revealed: false, ...over });

describe("formatting and the first dip", () => {
	it("formats p to three places, with a floor", () => {
		expect(formatP(0.0316)).toBe("0.032");
		expect(formatP(0.0004)).toBe("<0.001");
	});

	it("finds the first day under alpha, strictly", () => {
		expect(firstDip([0.2, 0.05, 0.04], 0.05)).toBe(3);
		expect(firstDip([0.2, 0.5], 0.05)).toBeNull();
		expect(firstDip(runs[0].p, s.alpha)).toBe(18);
	});
});

describe("shipping", () => {
	it("is allowed only on a day under alpha, before the run is over", () => {
		expect(canShip(runs[0], at({ day: 17 }), s)).toBe(false);
		expect(canShip(runs[0], at({ day: 18 }), s)).toBe(true);
		expect(canShip(runs[0], at({ day: 18, revealed: true }), s)).toBe(false);
		expect(canShip(runs[0], at({ day: 18, shipped: 18 }), s)).toBe(false);
	});
});

describe("words", () => {
	it("says today's number in words, not just color", () => {
		const d = describeDay(runs[0], at({ day: 18 }), 20, s);
		expect(d.eyebrow).toBe("Run 1 of 20 · seed 1");
		expect(d.p).toBe("0.032");
		expect(d.under).toBe(true);
		expect(d.chip).toMatch(/^Under 0\.05/);
		expect(describeDay(runs[0], at({ day: 3 }), 20, s).chip).toMatch(/^Over 0\.05/);
	});

	it("reveals the truth, what the reader did and what the planned end said", () => {
		const shipped = describeReveal(runs[0], at({ day: 18, shipped: 18, revealed: true }), s);
		expect(shipped.truth).toMatch(/identical/);
		expect(shipped.you).toMatch(/shipped on day 18 at p = 0\.032: a false positive/);
		expect(shipped.planned).toMatch(/Day 30, the planned end: p = 0\.381/);
		expect(shipped.planned).toMatch(/no winner/);

		const held = describeReveal(runs[0], at({ day: 30, revealed: true }), s);
		expect(held.you).toMatch(/held on through the dip on day 18/);

		const early = describeReveal(runs[0], at({ day: 5, revealed: true }), s);
		expect(early.you).toMatch(/would have shipped on day 18/);

		const never = describeReveal(runs[1], at({ index: 1, day: 30, revealed: true }), s);
		expect(never.you).toMatch(/never went under 0\.05/);
	});

	it("owns up when the planned end itself is a false positive (run 4)", () => {
		const r = describeReveal(runs[3], at({ index: 3, day: 30, revealed: true }), s);
		expect(r.planned).toMatch(/under 0\.05\. Even one planned look/);
	});
});

describe("tally", () => {
	it("counts only revealed runs, and matches the published counts over all 20", () => {
		expect(tally(runs, runs.map(() => undefined), s).revealed).toBe(0);
		const all = tally(runs, runs.map(() => null), s);
		expect(all.revealed).toBe(20);
		expect(all.youShipped).toBe(0);
		expect(all.peekShipped).toBe(data.crossedCount);
		expect(all.plannedShipped).toBe(data.finalCount);

		// Runs 1, 2 and 4 revealed: run 1 dips on day 18; run 4 dips and is still under 0.05 on day 30.
		const some = tally(runs, [18, null, undefined, null], s);
		expect(some).toEqual({ revealed: 3, youShipped: 1, peekShipped: 2, plannedShipped: 1 });
		expect(tallyWords(some, 20)).toBe(
			"3 runs revealed of 20: you shipped 1, a change that did nothing. Peeking daily and shipping at the first dip would have shipped 2; checking once on the planned day, 1.",
		);
	});
});

describe("chart, table and strip", () => {
	it("draws only the days seen so far, then the whole run once revealed", () => {
		const count = (svg: string) => (svg.match(/<circle /g) ?? []).length + (svg.match(/<path d="M/g) ?? []).length;
		expect(count(chartSvg(runs[0], at({ day: 7 }), s))).toBe(7);
		expect(count(chartSvg(runs[0], at({ day: 18, shipped: 18, revealed: true }), s))).toBe(30);
	});

	it("marks days under alpha with a different shape, and labels the stop", () => {
		const svg = chartSvg(runs[0], at({ day: 18, shipped: 18, revealed: true }), s);
		// Run 1 is under 0.05 on days 18 to 21 and 25: five diamonds.
		expect((svg.match(/<path d="M/g) ?? []).length).toBe(runs[0].p.filter((v) => v < 0.05).length);
		expect(svg).toContain("YOU SHIPPED · DAY 18");
		expect(svg).toContain('role="img"');
	});

	it("puts the same days in the table", () => {
		const html = tableHtml(runs[0], at({ day: 4 }), s);
		expect((html.match(/<tr class="border-b border-ink\/20">/g) ?? []).length).toBe(4);
		expect(html).toContain("<td class=\"py-1.5 pr-4 font-mono\">0.794</td>");
	});

	it("shows one strip cell per run, hiding unrevealed outcomes", () => {
		const html = stripHtml(runs, runs.map((_, i) => (i === 0 ? 18 : undefined)), 1, s);
		expect((html.match(/<li/g) ?? []).length).toBe(20);
		expect(html).toContain("✗ D18");
		expect(html).toContain('aria-label="Run 1: a daily peeker ships on day 18; you shipped on day 18."');
		expect((html.match(/not revealed yet/g) ?? []).length).toBe(19);
	});
});
