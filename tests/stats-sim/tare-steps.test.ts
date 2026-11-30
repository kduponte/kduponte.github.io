import { describe, expect, it } from "vitest";
import { excludesZero, type DayReading } from "../../src/lib/stats-sim/cuped-readings";
import {
	axisPct,
	axisTicks,
	chartHtml,
	clearDays,
	clearForGoodFrom,
	describeDay,
	firstClearDay,
	historyText,
	narrowerPct,
	num,
	signed,
	slipDays,
	tableHtml,
	tareReadings,
	TARE_CONFIG,
	widthRatioRange,
} from "../../src/lib/stats-sim/tare-steps";

const readings = tareReadings();
const { days } = readings;
const at = (day: number) => day - 1;

describe("formatting", () => {
	it("uses a true minus and never prints −0.00", () => {
		expect(num(-1.284)).toBe("−1.28");
		expect(num(-0.001)).toBe("0.00");
		expect(signed(3.171)).toBe("+3.17");
		expect(signed(-0.06)).toBe("−0.06");
		expect(signed(0.001)).toBe("0.00");
	});
});

describe("the run's clearance history (seed 1)", () => {
	it("is the live experiment's defaults at seed 1", () => {
		expect(TARE_CONFIG).toMatchObject({ seed: 1, correlation: 0.75, true_lift: 4, visitors_per_day: 30, days: 20 });
	});

	it("finds both readings first leave out zero on day 5", () => {
		expect(firstClearDay(days, "raw")).toBe(5);
		expect(firstClearDay(days, "cuped")).toBe(5);
	});

	it("has the raw interval slip back over zero on days 6 and 7, and the tared one never", () => {
		expect(slipDays(days, "raw")).toEqual([6, 7]);
		expect(slipDays(days, "cuped")).toEqual([]);
		expect(clearForGoodFrom(days, "raw")).toBe(8);
		expect(clearForGoodFrom(days, "cuped")).toBe(5);
	});

	it("tells each side's history in words", () => {
		expect(historyText(days, "raw")).toBe("first left out zero on day 5, covered it again on days 6 and 7, and stayed clear from day 8 on");
		expect(historyText(days, "cuped")).toBe("first left out zero on day 5 and never covered it again");
	});

	it("handles runs that never clear or end covering zero", () => {
		const fake = (clear: boolean[]): DayReading[] =>
			clear.map((c, i) => {
				const r = c ? { lift: 3, low: 1, high: 5, p: 0.01 } : { lift: 1, low: -1, high: 3, p: 0.4 };
				return { day: i + 1, visitors: 60 * (i + 1), raw: r, cuped: r };
			});
		expect(historyText(fake([false, false]), "raw")).toBe("never left out zero");
		expect(clearForGoodFrom(fake([true, false]), "raw")).toBeNull();
		expect(historyText(fake([true, false, true, false]), "raw")).toBe("first left out zero on day 1, covered it again on days 2 and 4, and ended the run covering it");
		expect(clearDays(fake([false, true, true]), "raw")).toEqual([2, 3]);
	});

	it("keeps the tared interval about two-thirds as wide as the raw one on every day", () => {
		const { min, max } = widthRatioRange(days);
		const predicted = Math.sqrt(1 - 0.75 ** 2);
		expect(min).toBeGreaterThan(predicted - 0.01);
		expect(max).toBeLessThan(predicted + 0.04);
		expect(narrowerPct(days[at(20)])).toBe(33);
	});
});

describe("describeDay", () => {
	it("reads day 1 raw, with the prompt and no tared lines", () => {
		const v = describeDay(readings, 0, false);
		expect(v.eyebrow).toBe("Day 1 of 20 · 60 visitors");
		expect(v.sideLabel).toBe("Raw");
		expect(v.liftText).toBe("+1.27");
		expect(v.verdict).toMatch(/^Covers zero/);
		expect(v.intervalText).toBe("95% interval −8.05 to 10.58 · width 18.63 · p = 0.790");
		expect(v.compare).toBeNull();
		expect(v.contrast).toBeNull();
		expect(v.summary).toBeNull();
		expect(v.nextLabel).toBe("Next day →");
	});

	it("on day 7, the raw reading can't call it and the tared one can", () => {
		const raw = describeDay(readings, at(7), false);
		const tared = describeDay(readings, at(7), true);
		expect(raw.verdict).toMatch(/^Covers zero/);
		expect(raw.intervalText).toContain("p = 0.060");
		expect(tared.sideLabel).toBe("Tared (CUPED)");
		expect(tared.verdict).toMatch(/^Leaves out zero/);
		expect(tared.intervalText).toContain("p = 0.005");
		expect(tared.contrast).toMatch(/can't call it today/);
		expect(tared.compare).toContain(`by ${narrowerPct(days[at(7)])}%`);
	});

	it("matches every verdict to the interval it describes", () => {
		days.forEach((d, i) => {
			for (const tared of [false, true]) {
				const r = tared ? d.cuped : d.raw;
				expect(describeDay(readings, i, tared).verdict.startsWith("Leaves out zero")).toBe(excludesZero(r));
			}
		});
	});

	it("tells the whole-run story on the last day, and offers to start over", () => {
		const raw = describeDay(readings, at(20), false);
		const tared = describeDay(readings, at(20), true);
		expect(raw.summary).toBe("Over all 20 days, the raw interval first left out zero on day 5, covered it again on days 6 and 7, and stayed clear from day 8 on.");
		expect(tared.summary).toContain("The tared interval first left out zero on day 5 and never covered it again.");
		expect(raw.nextLabel).toBe("Start over ↺");
		expect(tared.compare).toBe("Untared, the same visitors read +3.17 (0.90 to 5.44, p = 0.006). Taring narrowed the interval by 33%, from 4.54 to 3.02 points.");
	});
});

describe("the chart", () => {
	it("maps the shared axis: −12 at the left edge, zero in the middle, +12 at the right", () => {
		expect(readings.axisMax).toBe(12);
		expect(axisPct(readings, -12)).toBe(0);
		expect(axisPct(readings, 0)).toBe(50);
		expect(axisPct(readings, 12)).toBe(100);
		expect(axisPct(readings, 40)).toBe(100);
		expect(axisTicks(readings)).toEqual([-12, -8, -4, 0, 4, 8, 12]);
	});

	const barCount = (html: string) => (html.match(/h-\[8px\]/g) ?? []).length;

	it("draws one raw bar per day so far, and adds the tared bars only once tared", () => {
		expect(barCount(chartHtml(readings, at(7), false))).toBe(7);
		expect(barCount(chartHtml(readings, at(7), true))).toBe(14);
		expect(barCount(chartHtml(readings, at(20), true))).toBe(40);
	});

	it("places each bar at its interval", () => {
		const d = days[at(20)];
		const html = chartHtml(readings, at(20), true);
		const left = axisPct(readings, d.cuped.low);
		const width = Math.round((axisPct(readings, d.cuped.high) - left) * 100) / 100;
		expect(html).toContain(`left:${left}%;width:${width}%;top:13px`);
	});

	it("marks the current day and lists every day of the run", () => {
		const html = chartHtml(readings, at(7), false);
		expect(html).toContain("▸ Day 7");
		expect((html.match(/>(▸ )?Day \d+</g) ?? []).length).toBe(20);
	});
});

describe("the table", () => {
	it("lists days so far, with tared columns only once tared", () => {
		const raw = tableHtml(readings, at(3), false);
		expect((raw.match(/<tr class="border-b border-line\/60">/g) ?? []).length).toBe(3);
		expect(raw).not.toContain("Tared lift");
		const tared = tableHtml(readings, at(20), true);
		expect(tared).toContain("Tared lift");
		expect(tared).toContain("1.72 to 4.74");
		expect(tared).toContain("33%");
	});
});
