// Fills the page with still pictures of the app. Each one is the real part from
// prototypes/editor-hero, taken by site-v2's own helpers, so it stays sharp at any size and
// can be made to work again later.
import { mountPieces } from "../site-v2/app-pieces.js";
import { loadAppSource, takePart } from "../site-v2/app-source.js";
import { fitParts } from "../site-v2/fit.js";

const HERO_REWRITE = "deepen";

// The whole window, dressed as the Mac app, at the moment a rewrite waits for the writer.
async function mountWindow(holder) {
    const appWindow = takePart(await loadAppSource(), "[data-editor-hero] .app");
    appWindow.dataset.shell = "mac";

    const view = appWindow.querySelector('[data-view="rewrite"]');
    const rewrite = view.querySelector(`[data-rewrite-text="${HERO_REWRITE}"]`);
    const card = view.querySelector("[data-card]");
    view.dataset.state = "rewritten";
    card.querySelector("[data-card-title]").textContent = rewrite.dataset.label;
    card.querySelector("[data-card-text]").append(rewrite.content.cloneNode(true));
    card.querySelector("[data-apply]").disabled = false;
    card.hidden = false;
    // The app puts its selection toolbar away while a rewrite waits.
    view.querySelector("[data-bubble]").hidden = true;

    holder.append(appWindow);
}

await Promise.all([mountPieces(document), mountWindow(document.querySelector("[data-app-window]"))]);

// They are pictures, so nothing in them takes the pointer or the keyboard.
for (const picture of document.querySelectorAll(".pl-app > *, .pl-shot > *")) picture.inert = true;
fitParts(document);
