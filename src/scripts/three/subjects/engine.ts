/**
 * The 22R-E as a viewer subject. Each system's parts are tinted by how many forum failure threads
 * hit that system; hover or tap a part to read its count. Pick a system (a part on the model or a
 * row in the table) and the engine turns to face it and that system's parts slide out toward you,
 * while the rest fades back; pick it again to put them back. Through the cut-away block the crank
 * turns at the factory idle speed, slowed 25 times, and each piston crown glows as its cylinder
 * fires, in the factory 1-3-4-2 order.
 */
import { build22REEngine } from "../../../lib/three/engine-22re-model";
import { crankAngleAt, type EngineSystem } from "../../../lib/three/engine-22re-data";
import { ENGINE_SHOW, hoverSystem, pinSystem, pinnedSystem, type EngineShowDetail } from "../engine-events";
import type { Camera, Color } from "three";
import type { SubjectFactory } from "../viewer";

const HIGHLIGHT = 0.35;
const FADE = 0.8;
/** Under reduced motion the crank holds here: just after cylinder 1 fires, so one crown glows. */
const STILL_ANGLE = 0.35;
/** Where the camera looks from (the viewer's default three-quarter view). */
export const VIEW_DIR = { x: 5.2, y: 1.6, z: 5.9 };
/**
 * The side to look at each system from, as a horizontal direction in the engine's own frame (+X the
 * timing-chain end, +Z the passenger side), chosen so its parts face the camera.
 */
export const FACE: Record<EngineSystem, [number, number]> = {
	drivetrain: [-1, -0.5], // the bellhousing, from behind on the cut-away side
	electrical: [0.6, -1], // alternator and distributor, at the front of the driver's side
	fuel: [0.3, 1], // plenum, injectors and rail on the passenger side
	cooling: [1, 0.35], // water pump, fan and thermostat housing at the front
	ac: [0.8, 1], // compressor, low at the front of the passenger side
	timing: [1, -0.4], // timing cover at the front
	headGasket: [0.2, -1], // its edge between block and head, on the cut-away side
	oil: [0.2, 1], // oil pan and valve cover gasket, from the passenger side
};
/** How far a picked system slides out toward the viewer, meters (the engine is about 0.6 m across). */
export const PULL_OUT = 0.09;
/** Seconds-ish time constants for the turn and the slide. */
const TURN_RATE = 5;
const SLIDE_RATE = 7;
/** A per-frame turn bigger than our own easing means someone is dragging; let them have it. */
const DRAG_JUMP = 0.02;

/** The engine's turn about Y that puts `system`'s side toward the camera, nearest to `now`. */
export function yawToFace(system: EngineSystem, now: number): number {
	const [fx, fz] = FACE[system];
	const want = Math.atan2(fz, fx) - Math.atan2(VIEW_DIR.z, VIEW_DIR.x);
	return now + Math.atan2(Math.sin(want - now), Math.cos(want - now));
}

/** Where a system's group sits when pulled out by `amount` (0 home, 1 fully out), in the engine's frame. */
export function pullOffset(system: EngineSystem, amount: number): [number, number, number] {
	const [fx, fz] = FACE[system];
	const len = Math.hypot(fx, fz);
	const e = amount * amount * (3 - 2 * amount); // ease in and out
	return [(fx / len) * PULL_OUT * e, 0.02 * e, (fz / len) * PULL_OUT * e];
}

const createEngine: SubjectFactory = ({ THREE, host, reducedMotion, requestRender }) => {
	const root = host.closest<HTMLElement>("[data-engine-root]") ?? host;
	const tints = JSON.parse(host.dataset.tints ?? "{}") as Partial<Record<EngineSystem, string>>;
	const engine = build22REEngine({ tints });
	// It holds still until dragged, so start on the cut-away driver's side with the timing-chain end in view.
	engine.group.rotation.y = -1.9;
	engine.setCrank(STILL_ANGLE);
	const keyList = Object.keys(engine.systemMaterials) as EngineSystem[];

	const raycaster = new THREE.Raycaster();
	const pointer = new THREE.Vector2();
	const pick = (x: number, y: number, camera: Camera): EngineSystem | null => {
		pointer.set(x, y);
		raycaster.setFromCamera(pointer, camera);
		const hit = raycaster.intersectObjects(engine.parts, false)[0];
		return (hit?.object.userData.system as EngineSystem | undefined) ?? null;
	};

	// Turning to a system and sliding its parts out.
	const yawFor = (system: EngineSystem) => yawToFace(system, engine.group.rotation.y);
	let targetYaw: number | null = null;
	let lastYaw = engine.group.rotation.y;
	const pulled = Object.fromEntries(keyList.map((k) => [k, 0])) as Record<EngineSystem, number>;
	let pinned: EngineSystem | null = null;
	const placeSystem = (k: EngineSystem) => engine.systemGroups[k].position.set(...pullOffset(k, pulled[k]));
	const onPin = () => {
		const next = pinnedSystem(root);
		if (next === pinned) return;
		pinned = next;
		if (next) targetYaw = yawFor(next);
		if (reducedMotion) {
			if (targetYaw !== null) engine.group.rotation.y = lastYaw = targetYaw;
			targetYaw = null;
			for (const k of keyList) {
				pulled[k] = k === pinned ? 1 : 0;
				placeSystem(k);
			}
		}
		requestRender();
	};

	// While one system is shown, the others fade toward gray so the shown one stands alone.
	const base = Object.fromEntries(keyList.map((k) => [k, engine.systemMaterials[k].color.clone()])) as Record<EngineSystem, Color>;
	const faded = new THREE.Color("#9a9da0");
	let shown: EngineSystem | null = null;
	const highlight = (system: EngineSystem | null) => {
		if (system === shown) return;
		shown = system;
		for (const k of keyList) {
			const m = engine.systemMaterials[k];
			m.emissiveIntensity = k === shown ? HIGHLIGHT : 0;
			m.color.copy(base[k]);
			if (shown && k !== shown) m.color.lerp(faded, FADE);
		}
		requestRender();
	};
	const onShow = (e: Event) => {
		highlight((e as CustomEvent<EngineShowDetail>).detail.system);
		onPin();
	};
	root.addEventListener(ENGINE_SHOW, onShow);
	// The 3D loads lazily, so someone may have picked a system in the table before it got here.
	highlight((root.dataset.shown as EngineSystem | undefined) || null);
	onPin();

	return {
		root: engine.group,
		spin: engine.group,
		framing: { target: new THREE.Vector3(-0.07, 0.1, 0), turnRadius: 0.6, halfHeight: 0.33, viewDir: new THREE.Vector3(VIEW_DIR.x, VIEW_DIR.y, VIEW_DIR.z) },
		// Holds still until dragged; the page shows a drag-to-spin hint instead.
		autoSpeed: 0,
		update({ t, dt }) {
			if (!reducedMotion) engine.setCrank(crankAngleAt(t));
			if (reducedMotion) return;
			// Turn toward the picked system, unless someone grabs the engine mid-turn.
			if (Math.abs(engine.group.rotation.y - lastYaw) > DRAG_JUMP) targetYaw = null;
			if (targetYaw !== null) {
				const r = engine.group.rotation.y;
				const next = r + (targetYaw - r) * (1 - Math.exp(-dt * TURN_RATE));
				engine.group.rotation.y = Math.abs(targetYaw - next) < 1e-3 ? targetYaw : next;
				if (engine.group.rotation.y === targetYaw) targetYaw = null;
			}
			lastYaw = engine.group.rotation.y;
			// Slide the picked system out and the others home.
			for (const k of keyList) {
				const want = k === pinned ? 1 : 0;
				if (pulled[k] === want) continue;
				const step = dt * SLIDE_RATE * 0.35;
				pulled[k] = want > pulled[k] ? Math.min(want, pulled[k] + step) : Math.max(want, pulled[k] - step);
				placeSystem(k);
			}
		},
		busy: () => targetYaw !== null || keyList.some((k) => pulled[k] !== (k === pinned ? 1 : 0)),
		onPointerAt(x, y, camera) {
			hoverSystem(root, pick(x, y, camera));
		},
		onHover(h) {
			if (!h) hoverSystem(root, null);
		},
		onTapAt(x, y, camera) {
			pinSystem(root, pick(x, y, camera));
		},
		dispose() {
			root.removeEventListener(ENGINE_SHOW, onShow);
			engine.dispose();
		},
	};
};

export default createEngine;
