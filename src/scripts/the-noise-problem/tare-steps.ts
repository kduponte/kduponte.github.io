// "Tare the scale" controls: Back and Next day step through the run's days (Next wraps to day 1
// and untares at the end), and Tare switches the reading to the CUPED-adjusted one and adds its
// bars. Every word, bar and table cell comes from the same pure helpers the build used.
import { chartHtml, describeDay, tableHtml, tareReadings } from "../../lib/stats-sim/tare-steps";
import { wireTableToggle } from "../shared/chart-utils";

const readings = tareReadings();
const lastIndex = readings.days.length - 1;

for (const root of document.querySelectorAll<HTMLElement>("[data-tare]")) {
	const el = (key: string) => root.querySelector<HTMLElement>(`[data-t-${key}]`)!;
	const [eyebrow, side, lift, verdict, interval, prompt, taredBox, contrast, compare, summary, chart, table] = [
		"eyebrow",
		"side",
		"lift",
		"verdict",
		"interval",
		"prompt",
		"tared",
		"contrast",
		"compare",
		"summary",
		"chart",
		"table",
	].map(el);
	const prev = root.querySelector<HTMLButtonElement>("[data-t-prev]")!;
	const next = root.querySelector<HTMLButtonElement>("[data-t-next]")!;
	const tare = root.querySelector<HTMLButtonElement>("[data-t-tare]")!;

	const state = { index: 0, tared: false };

	const render = () => {
		const v = describeDay(readings, state.index, state.tared);
		eyebrow.textContent = v.eyebrow;
		side.textContent = v.sideLabel;
		lift.textContent = v.liftText;
		verdict.textContent = v.verdict;
		interval.textContent = v.intervalText;
		prompt.hidden = state.tared;
		taredBox.hidden = !state.tared;
		contrast.textContent = v.contrast ?? "";
		compare.textContent = v.compare ?? "";
		summary.hidden = v.summary === null;
		summary.textContent = v.summary ?? "";
		chart.setAttribute("aria-label", v.chartLabel);
		chart.innerHTML = chartHtml(readings, state.index, state.tared);
		table.innerHTML = tableHtml(readings, state.index, state.tared);
		prev.disabled = state.index === 0;
		next.textContent = v.nextLabel;
		tare.setAttribute("aria-pressed", String(state.tared));
		tare.textContent = state.tared ? "Untare" : "Tare";
	};

	prev.addEventListener("click", () => {
		state.index = Math.max(0, state.index - 1);
		render();
	});
	next.addEventListener("click", () => {
		if (state.index === lastIndex) {
			state.index = 0;
			state.tared = false;
		} else state.index += 1;
		render();
	});
	tare.addEventListener("click", () => {
		state.tared = !state.tared;
		render();
	});
	wireTableToggle(root);
}
