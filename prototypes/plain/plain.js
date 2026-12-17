// Fills the page with still pictures of the app. Each one is the real part from
// prototypes/editor-hero, taken by site-v2's own helpers, so it stays sharp at any size and
// can be made to work again later. The menu and the billing switch are site-v2's too.
import { mountPieces } from "../site-v2/app-pieces.js";
import { loadAppSource, takePart } from "../site-v2/app-source.js";
import { fitParts } from "../site-v2/fit.js";
import { initMenu } from "../site-v2/nav.js";
import { initPlans } from "../site-v2/plans.js";

const HERO_REWRITE = "deepen";

// The whole window, dressed as the Mac app.
async function takeWindow() {
    const appWindow = takePart(await loadAppSource(), "[data-editor-hero] .app");
    appWindow.dataset.shell = "mac";
    return appWindow;
}

// The hero's window stands at the moment a rewrite waits for the writer.
async function mountHero(holder) {
    const appWindow = await takeWindow();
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

// Sage's page is written in index.html. The window is put round it, with that page open.
async function mountSage(page) {
    const appWindow = await takeWindow();
    const { sagePage: title, words } = page.dataset;
    for (const row of appWindow.querySelectorAll("[data-chapter-row]")) {
        row.classList.toggle("is-current", row.textContent.trim() === title);
    }
    appWindow.querySelector(".app-crumb-page").textContent = title;
    appWindow.querySelector(".app-count").textContent = `${words} words`;

    const header = appWindow.querySelector(".app-header");
    while (header.nextElementSibling) header.nextElementSibling.remove();
    page.before(appWindow);
    header.after(page);
}

initMenu();
initPlans(document.querySelector("[data-plans]"));

await Promise.all([
    mountPieces(document),
    mountHero(document.querySelector("[data-app-window]")),
    mountSage(document.querySelector("[data-sage-page]")),
]);

// They are pictures, so nothing in them takes the pointer or the keyboard.
for (const picture of document.querySelectorAll(".pl-app > *, .pl-shot > *")) picture.inert = true;
fitParts(document);
