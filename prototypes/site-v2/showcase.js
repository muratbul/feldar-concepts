// The showcase experiment on site v2: the same sections, with the hero split into the pitch
// and a desktop holding the Mac app, the editor playing itself, and every section a screen.
import { mountPieces } from "./app-pieces.js";
import { autoplay } from "./autoplay.js";
import { initCanvas } from "./canvas.js";
import { mountEditor } from "./editor-window.js";
import { linkFeatures } from "./features.js";
import { fitParts } from "./fit.js";
import { initInstruct } from "./instruct.js";
import { initKeys } from "./keys.js";
import { initKeysGl } from "./keys-gl.js";
import { initMenu, keepLook, landOnTarget } from "./nav.js";
import { initPlaneGl } from "./plane-gl.js";
import { initRecord } from "./record.js";
import { initPlans } from "./plans.js";
import { initLineReveal } from "./reveal.js";
import { initSage } from "./sage.js";
import { dressTries, gatherNotes } from "./tries.js";

// The window is a size the Mac app opens at, wide enough for its full layout, and is zoomed
// to the desktop, leaving the wallpaper round it.
const WINDOW_WIDTH = 1100;
const WINDOW_HEIGHT = 800;
const DESKTOP_MARGIN = 32;

// The review switch, shown only with ?compare: each link changes one setting and keeps the
// others, and the current look and rendering are marked. ?render=css shows the CSS 3D scenes
// in place of WebGL, and ?tune opens the Library plane's tuning panel.
const settings = new URLSearchParams(location.search);
const rendering = settings.get("render") === "css" ? "css" : "webgl";

function linkReviewSwitch() {
    const current = { look: document.documentElement.dataset.look, render: rendering };
    for (const option of document.querySelectorAll("[data-look-option], [data-render-option]")) {
        const [name, value] = option.dataset.lookOption
            ? ["look", option.dataset.lookOption]
            : ["render", option.dataset.renderOption];
        const next = new URLSearchParams(settings);
        next.set(name, value);
        option.href = `?${next}`;
        if (current[name] === value) option.setAttribute("aria-current", "page");
    }

    const tune = document.querySelector("[data-tune-option]");
    const next = new URLSearchParams(settings);
    if (settings.has("tune")) {
        next.delete("tune");
        tune.setAttribute("aria-current", "page");
    } else {
        next.set("tune", "");
    }
    tune.href = `?${next}`;

    document.querySelector("[data-review-switch]").hidden = false;
}

// The editor's parts arrive together; each goes to its slot in the hero. They stay inside
// the hero, which the editor listens on. Of the foot only the status stays, for screen
// readers: the window shows what happened, and pressing play starts it again.
function placeParts(hero) {
    hero.querySelector('[data-slot="parts"]').append(hero.querySelector(":scope > .eh-parts"));
    hero.querySelector('[data-slot="window"]').append(hero.querySelector(":scope > .app"));
    const foot = hero.querySelector(":scope > .eh-foot");
    foot.className = "sr-only";
    for (const part of foot.querySelectorAll(".eh-sample, .eh-reset")) part.remove();
}

// On a phone the zoomed window would be too small to read or press, so there it takes the
// desktop's width in the app's narrow layout, unzoomed (showcase.css).
function fitWindow(screen, appWindow) {
    const phone = window.matchMedia("(max-width: 760px)");
    const fit = () => {
        const zoom = Math.min(
            1,
            (screen.clientWidth - 2 * DESKTOP_MARGIN) / WINDOW_WIDTH,
            (screen.clientHeight - 2 * DESKTOP_MARGIN) / WINDOW_HEIGHT,
        );
        appWindow.style.zoom = phone.matches ? "1" : String(zoom);
    };
    new ResizeObserver(fit).observe(screen);
    phone.addEventListener("change", fit);
}

if (settings.has("compare")) linkReviewSwitch();
keepLook();
initMenu();
initSage(document.querySelector("[data-sage-stage]").closest("section"));
initLineReveal(document);
initPlans(document.querySelector("[data-plans]"));
initInstruct(document.querySelector("#write"));

const hero = document.querySelector("[data-editor-mount]");
const features = linkFeatures(document.querySelector("[data-features]"));
const main = document.querySelector("main");

const [stage] = await Promise.all([mountEditor(hero), mountPieces(main), initKeys(document.querySelector("[data-keys]"))]);

placeParts(hero);
dressTries(hero);
gatherNotes(hero);
fitParts(main);
initCanvas(main.querySelector("[data-canvas]"));
initRecord(main.querySelector("#record"));

const appWindow = hero.querySelector(".app");
appWindow.dataset.shell = "mac";
fitWindow(hero.querySelector('[data-slot="window"]'), appWindow);
autoplay({
    hero,
    stage,
    desktop: hero.querySelector(".sx-desktop"),
    button: hero.querySelector("[data-hero-pause]"),
});

landOnTarget();

// The WebGL scenes come last, so nothing else waits on them; the CSS scenes under them stay
// where WebGL2 is missing or the review switch asks for CSS.
if (rendering === "webgl") {
    const [plane] = await Promise.all([initPlaneGl(document.querySelector(".sx-plane-scene"), document.querySelector("[data-plane-pause]")), initKeysGl(document.querySelector("[data-keys]"), features)]);
    if (plane && settings.has("tune")) {
        const { tunePlane } = await import("./plane-tuner.js");
        tunePlane(plane);
    }
}
