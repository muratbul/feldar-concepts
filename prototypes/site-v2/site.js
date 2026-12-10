// Site v2 prototype: the sample editor in the hero, kept at the app's proportions, Sage on
// the page under it, and a card for each part of the app below that.
import { mountPieces } from "./app-pieces.js";
import { initCanvas } from "./canvas.js";
import { mountEditor } from "./editor-window.js";
import { fitParts } from "./fit.js";
import { initInstruct } from "./instruct.js";
import { initPlans } from "./plans.js";
import { initLineReveal } from "./reveal.js";
import { initSage } from "./sage.js";
import { dressTries, linkTries } from "./tries.js";

initSage(document.querySelector("[data-sage-stage]").closest("section"));
initLineReveal(document);
initPlans(document.querySelector("[data-plans]"));
initInstruct(document.querySelector("#write"));

const stage = document.querySelector("[data-editor-mount]");
const main = document.querySelector("main");

await Promise.all([mountEditor(stage), mountPieces(main)]);

dressTries(stage);
linkTries(stage, stage);
fitParts(main);
initCanvas(main.querySelector("[data-canvas]"));

const appWindow = stage.querySelector(".app");
const windowCell = document.createElement("div");
windowCell.className = "sv-window-cell";
appWindow.before(windowCell);
windowCell.append(appWindow);

const windowWidth = parseFloat(getComputedStyle(stage).getPropertyValue("--sv-window"));
// On a phone the zoomed window would be too small to read or press, so there it takes the
// column at its own size and the app's narrow layout, without the sidebar (site.css).
const phone = window.matchMedia("(max-width: 760px)");

// Elsewhere the window is zoomed to its column, as a screenshot would be, rather than
// reflowed into a layout the app does not have at that width.
function fitWindow() {
    appWindow.style.zoom = phone.matches ? "1" : String(Math.min(1, windowCell.clientWidth / windowWidth));
}

new ResizeObserver(fitWindow).observe(windowCell);
phone.addEventListener("change", fitWindow);
