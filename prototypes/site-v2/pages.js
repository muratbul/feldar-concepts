// The site's other pages (pages.css): fills in the app's parts, fits them to their screens, and
// runs the plans' billing switch and the word counter where a page has one.
import { mountPieces } from "./app-pieces.js";
import { loadAppSource, takePart } from "./app-source.js";
import { initCounter } from "./counter.js";
import { fitParts } from "./fit.js";
import { initMenu, keepLook, landOnTarget } from "./nav.js";
import { initPlans } from "./plans.js";
import { initLineReveal } from "./reveal.js";

// The app's whole window, as a picture: the hero's editor at rest, dressed as the Mac app.
async function mountWindow(holder) {
    const appWindow = takePart(await loadAppSource(), "[data-editor-hero] .app");
    appWindow.dataset.shell = "mac";
    appWindow.inert = true;
    holder.append(appWindow);
}

keepLook();
initMenu();
initLineReveal(document);

const plans = document.querySelector("[data-plans]");
if (plans) initPlans(plans);

const counter = document.querySelector("[data-counter]");
if (counter) initCounter(counter);

const main = document.querySelector("main");
await Promise.all([mountPieces(main), ...[...main.querySelectorAll("[data-app-window]")].map(mountWindow)]);
for (const piece of main.querySelectorAll("[data-app-piece]")) piece.inert = true;
fitParts(main);
landOnTarget();
