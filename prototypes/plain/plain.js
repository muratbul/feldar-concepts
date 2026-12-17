// Puts the app on the page. Every part is the real one from prototypes/editor-hero, taken by
// site-v2's own helpers, so it stays sharp at any size. The hero's window plays itself, with
// site-v2's player; the parts in the sections below are pictures, a few of which move once as they
// come into sight (motion.js). The menu and the billing switch are site-v2's too.
import { mountPieces } from "../site-v2/app-pieces.js";
import { loadAppSource, takePart } from "../site-v2/app-source.js";
import { autoplay } from "../site-v2/autoplay.js";
import { mountEditor } from "../site-v2/editor-window.js";
import { fitParts } from "../site-v2/fit.js";
import { initMenu } from "../site-v2/nav.js";
import { initPlans } from "../site-v2/plans.js";
import { initMotion } from "./motion.js";

// The editor's parts arrive together in the hero, which the editor listens on. The window goes to
// its slot. The editor and the player work through the list of scenes, so it stays, out of sight,
// and of the foot only the status stays, for screen readers.
async function mountHero(hero) {
    const stage = await mountEditor(hero);
    const part = (selector) => hero.querySelector(`:scope > ${selector}`);

    part(".eh-parts").hidden = true;

    const appWindow = part(".app");
    appWindow.dataset.shell = "mac";
    hero.querySelector('[data-slot="window"]').append(appWindow);

    const foot = part(".eh-foot");
    foot.className = "sr-only";
    for (const extra of foot.querySelectorAll(".eh-sample, .eh-reset")) extra.remove();
    return stage;
}

// Sage's page is written in index.html. The window is put round it, with that page open.
async function mountSage(page) {
    const appWindow = takePart(await loadAppSource(), "[data-editor-hero] .app");
    appWindow.dataset.shell = "mac";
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

const hero = document.querySelector("[data-editor-mount]");

// The bar wears the ground of the section it stands on. Of the sections between the bar's foot and
// the middle of the screen, that is the first. A link in the bar brings a section's edge right to
// the bar's foot, so the look starts two pixels under it, past the section before.
const bar = document.querySelector(".pl-bar");
const sections = [...document.querySelectorAll("main > section, .pl-footer")];
const inSight = new Set();
const watcher = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) inSight[isIntersecting ? "add" : "delete"](target);
    const under = sections.find((section) => inSight.has(section));
    if (under) bar.dataset.on = under.matches(".pl-stone") ? "stone" : "white";
}, { rootMargin: `-${bar.offsetHeight + 2}px 0px -50% 0px` });
for (const section of sections) watcher.observe(section);

const [stage] = await Promise.all([
    mountHero(hero),
    mountPieces(document),
    mountSage(document.querySelector("[data-sage-page]")),
]);

// The sections' pictures take neither the pointer nor the keyboard.
for (const picture of document.querySelectorAll(".pl-shot > *")) picture.inert = true;
fitParts(document);
initMotion(document);
autoplay({
    hero,
    stage,
    desktop: hero.querySelector(".pl-app"),
    button: hero.querySelector("[data-hero-pause]"),
});
