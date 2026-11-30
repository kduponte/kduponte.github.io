// "Would you have stopped?": Next day steps the test one day, Fast-forward runs ahead and pauses on
// any day p is under alpha, Stop and ship ends the run on such a day, and Reveal ends it and shows
// the truth. Next run moves through the 20 runs in order. Every word, chart and table row comes
// from the same pure helpers the build used, so the first render and every later one match.
import {
	canShip,
	chartSvg,
	describeDay,
	describeReveal,
	stripHtml,
	tableHtml,
	tally,
	tallyWords,
	type Outcome,
	type ReplayRunData,
	type ReplaySettings,
	type ReplayState,
} from "../../lib/stats-sim/peek-replay-view";
import { wireTableToggle } from "../shared/chart-utils";

const FF_STEP_MS = 140;

for (const root of document.querySelectorAll<HTMLElement>("[data-replay]")) {
	const runs = JSON.parse(root.dataset.runs ?? "[]") as ReplayRunData[];
	const s: ReplaySettings = { alpha: Number(root.dataset.alpha), days: Number(root.dataset.days), pMin: Number(root.dataset.pmin) };
	if (!runs.length) continue;
	const el = (key: string) => root.querySelector<HTMLElement>(`[data-r-${key}]`)!;
	const [eyebrow, day, p, chip, prompt, controls, revealed, truth, you, planned, chart, table, strip, words, bars] = [
		"eyebrow",
		"day",
		"p",
		"chip",
		"prompt",
		"controls",
		"revealed",
		"truth",
		"you",
		"planned",
		"chart",
		"table",
		"strip",
		"tally-words",
		"bars",
	].map(el);
	const btn = (key: string) => root.querySelector<HTMLButtonElement>(`[data-r-${key}]`)!;
	const [nextDay, ff, ship, reveal, nextRun] = ["next-day", "ff", "ship", "reveal", "next-run"].map(btn);
	const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

	const state: ReplayState = { index: 0, day: 1, shipped: null, revealed: false };
	const outcomes: (Outcome | undefined)[] = runs.map(() => undefined);
	let timer = 0;

	const setEnabled = (b: HTMLButtonElement, on: boolean) => b.setAttribute("aria-disabled", String(!on));
	const enabled = (b: HTMLButtonElement) => b.getAttribute("aria-disabled") !== "true";
	const stopFF = () => {
		if (timer) window.clearInterval(timer);
		timer = 0;
		ff.setAttribute("aria-pressed", "false");
	};

	const drawChart = () => {
		const width = Math.round(chart.clientWidth) || 640;
		chart.innerHTML = chartSvg(runs[state.index], state, s, width, width < 460 ? 240 : 280);
	};

	const render = () => {
		const run = runs[state.index];
		const d = describeDay(run, state, runs.length, s);
		eyebrow.textContent = d.eyebrow;
		day.textContent = String(state.day);
		p.textContent = d.p;
		chip.textContent = d.chip;
		chip.classList.toggle("bg-ink", d.under);
		chip.classList.toggle("text-paper", d.under);
		prompt.textContent = d.prompt;

		const over = state.revealed || state.shipped !== null;
		setEnabled(nextDay, !over && state.day < s.days);
		setEnabled(ff, !over && state.day < s.days);
		setEnabled(ship, canShip(run, state, s));
		setEnabled(reveal, !state.revealed);

		controls.hidden = over;
		revealed.hidden = !state.revealed;
		if (state.revealed) {
			const r = describeReveal(run, state, s);
			truth.textContent = r.truth;
			you.textContent = r.you;
			planned.textContent = r.planned;
		}
		drawChart();
		table.innerHTML = tableHtml(run, state, s);
		strip.innerHTML = stripHtml(runs, outcomes, state.index, s);
		const t = tally(runs, outcomes, s);
		words.textContent = tallyWords(t, runs.length);
		bars.hidden = t.revealed === 0;
	};

	const step = () => {
		if (state.revealed || state.shipped !== null || state.day >= s.days) return false;
		state.day++;
		return true;
	};
	const underToday = () => runs[state.index].p[state.day - 1] < s.alpha;

	nextDay.addEventListener("click", () => {
		if (!enabled(nextDay)) return;
		stopFF();
		step();
		render();
	});
	ff.addEventListener("click", () => {
		if (!enabled(ff)) return;
		if (timer) return stopFF();
		// Always move at least a day, then stop on the next day under alpha or at the planned end.
		const done = () => underToday() || state.day >= s.days;
		if (reducedMotion) {
			while (step() && !done());
			render();
			return;
		}
		ff.setAttribute("aria-pressed", "true");
		timer = window.setInterval(() => {
			if (!step() || done()) stopFF();
			render();
		}, FF_STEP_MS);
	});
	ship.addEventListener("click", () => {
		if (!enabled(ship)) return;
		stopFF();
		state.shipped = state.day;
		state.revealed = true;
		outcomes[state.index] = state.shipped;
		render();
		nextRun.focus();
	});
	reveal.addEventListener("click", () => {
		if (!enabled(reveal)) return;
		stopFF();
		state.revealed = true;
		outcomes[state.index] = state.shipped;
		render();
		nextRun.focus();
	});
	nextRun.addEventListener("click", () => {
		stopFF();
		state.index = (state.index + 1) % runs.length;
		state.day = 1;
		state.shipped = null;
		state.revealed = false;
		render();
		nextDay.focus();
	});

	// Redraw at the box's real width (so text stays legible on a phone), only when the width changes.
	let lastW = 0;
	new ResizeObserver(() => {
		const width = Math.round(chart.clientWidth);
		if (width && width !== lastW) {
			lastW = width;
			drawChart();
		}
	}).observe(chart);
	wireTableToggle(root);
	render();
}
