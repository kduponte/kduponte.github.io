import { describe, expect, it } from "vitest";
import { runPeekingStudy } from "../../src/lib/stats-sim/peeking-study";
import { defaultPeekingStudyConfig } from "../../src/lib/stats-sim/peeking-study-defaults";
import { PUBLISHED_DEFAULTS, inflationLabel, ratePercent, rateLabel } from "../../src/lib/stats-sim/peeking-published";

describe("published peeking rates", () => {
	it("print the way the page has always printed them", () => {
		const { frequentist: f, bayesian: b, alwaysValid: a } = PUBLISHED_DEFAULTS;
		expect([f.finalDay, f.anyDay, b.finalDay, b.anyDay, a.finalDay, a.anyDay].map(rateLabel)).toEqual([
			"4.6%",
			"26.6%",
			"5.5%",
			"32.7%",
			"0.07%",
			"0.47%",
		]);
		expect([f.anyDay, b.anyDay, a.anyDay].map(ratePercent)).toEqual([26.6, 32.7, 0.47]);
		expect(inflationLabel(f)).toBe("5.8x");
		expect(inflationLabel(b)).toBe("5.9x");
	});

	it("match a fresh run of the page's own study at the chart's default settings, within sampling error", () => {
		const trials = 2000;
		const r = runPeekingStudy(defaultPeekingStudyConfig(1, trials));
		const fresh = {
			frequentist: { finalDay: r.frequentist_final_day_rate, anyDay: r.frequentist_any_day_rate },
			bayesian: { finalDay: r.bayesian_final_day_rate, anyDay: r.bayesian_any_day_rate },
			alwaysValid: { finalDay: r.always_valid_final_day_rate, anyDay: r.always_valid_any_day_rate },
		};
		for (const method of ["frequentist", "bayesian", "alwaysValid"] as const) {
			for (const look of ["finalDay", "anyDay"] as const) {
				const p = PUBLISHED_DEFAULTS[method][look];
				// 3.5 binomial standard errors at this run's size, plus a small floor for the near-zero rates.
				const tolerance = 3.5 * Math.sqrt((p * (1 - p)) / trials) + 0.002;
				expect(Math.abs(fresh[method][look] - p), `${method} ${look}`).toBeLessThan(tolerance);
			}
		}
	});
});
