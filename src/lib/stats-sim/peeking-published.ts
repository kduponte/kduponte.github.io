// The peeking study's results at the settings its chart opens on (peeking-study-defaults.ts:
// revenue per user, 1% spend rate, $50 average, 500,000 visitors per arm per day, 30 days, weak
// prior), as the page publishes them. One place for every section that quotes them: Key findings,
// the study's black band and "Would you have stopped?". The figures come from a large run of the
// page's own study; tests/stats-sim/peeking-published.test.ts reruns it from a fixed seed and fails
// if any figure falls outside sampling error, so the prose can't drift from the simulation either.

export interface PublishedRates {
	/** Checked once, on the planned last day. */
	finalDay: number;
	/** Checked every day, stopping at the first "winner". */
	anyDay: number;
}

export const PUBLISHED_DEFAULTS: { frequentist: PublishedRates; bayesian: PublishedRates; alwaysValid: PublishedRates } = {
	frequentist: { finalDay: 0.046, anyDay: 0.266 },
	bayesian: { finalDay: 0.055, anyDay: 0.327 },
	alwaysValid: { finalDay: 0.0007, anyDay: 0.0047 },
};

/** A rate as the page prints it: one decimal, two under 1% ("26.6%", "0.47%"). */
export function rateLabel(rate: number): string {
	const pct = rate * 100;
	return `${pct.toFixed(pct < 1 ? 2 : 1)}%`;
}

/** A rate as a percent number for bar charts (26.6, 0.47). */
export function ratePercent(rate: number): number {
	const pct = rate * 100;
	return Number(pct.toFixed(pct < 1 ? 2 : 1));
}

/** How many times checking daily inflates checking once, as the page prints it ("5.8x"). */
export function inflationLabel(r: PublishedRates): string {
	return `${(r.anyDay / r.finalDay).toFixed(1)}x`;
}
