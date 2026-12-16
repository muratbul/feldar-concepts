// What every page of the site shares in its bar and its links.

// The light look is chosen in the address, so it is passed on to the site's own pages.
export function keepLook() {
    if (document.documentElement.dataset.look !== "light") return;
    for (const link of document.querySelectorAll("a[href]")) {
        const isOwnPage = /^[\w-]+\.html/.test(link.getAttribute("href"));
        if (!isOwnPage) continue;
        const url = new URL(link.href);
        url.searchParams.set("look", "light");
        link.href = url.href;
    }
}

// The phone's menu shuts on Escape and on a press outside it.
export function initMenu() {
    const menu = document.querySelector("[data-menu]");
    if (!menu) return;
    document.addEventListener("pointerdown", (event) => {
        if (!menu.contains(event.target)) menu.open = false;
    });
    menu.addEventListener("keydown", (event) => {
        if (event.key !== "Escape" || !menu.open) return;
        menu.open = false;
        menu.querySelector("summary").focus();
    });
    menu.addEventListener("click", (event) => {
        if (event.target.closest("a")) menu.open = false;
    });
}

// A link to a part of a page is followed before the app's parts arrive and push it down, so the
// page goes to it again once they are in, unless the visitor has moved by then.
let hasMoved = false;
for (const name of ["wheel", "touchmove", "keydown", "pointerdown"]) {
    addEventListener(name, () => (hasMoved = true), { once: true, passive: true });
}

export async function landOnTarget() {
    const target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (!target) return;
    // The parts are fitted to their screens on the frame after they arrive.
    await document.fonts.ready;
    for (let frame = 0; frame < 3; frame += 1) await new Promise(requestAnimationFrame);
    if (!hasMoved) target.scrollIntoView({ behavior: "instant" });
}
