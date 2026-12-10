// The glass keys in Also in Feldar. Each key carries an icon from the app's own sprite,
// copied inline so its strokes can grow with the key: in the app they keep a hairline at any
// size, which at key size would read as wire. Sage's key carries Sage's mark from the page.
// The keys lean a little toward the pointer while it is over them.
const SPRITE = new URL("../editor-hero/app-icons.svg", import.meta.url);
const SVG = "http://www.w3.org/2000/svg";
const LEAN = 10;

async function loadSprite() {
    const response = await fetch(SPRITE);
    if (!response.ok) {
        throw new Error(`Could not load the app's icons from ${SPRITE}: ${response.status}`);
    }
    return new DOMParser().parseFromString(await response.text(), "image/svg+xml");
}

function inlineIcon(sprite, name) {
    const symbol = sprite.getElementById(name);
    if (!symbol) throw new Error(`The app's sprite has no ${name} icon`);
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", symbol.getAttribute("viewBox"));
    svg.setAttribute("fill", symbol.getAttribute("fill") ?? "currentColor");
    for (const child of symbol.children) {
        const copy = document.importNode(child, true);
        for (const shape of [copy, ...copy.querySelectorAll("*")]) shape.removeAttribute("vector-effect");
        svg.append(copy);
    }
    return svg;
}

function sageMark() {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", "sx-key-mark");
    const use = document.createElementNS(SVG, "use");
    use.setAttribute("href", "#sg-mark");
    svg.append(use);
    return svg;
}

export async function initKeys(field) {
    const sprite = await loadSprite();
    for (const key of field.querySelectorAll("[data-key-icon]")) {
        const { keyIcon } = key.dataset;
        key.append(keyIcon === "sage" ? sageMark() : inlineIcon(sprite, keyIcon));
    }

    const card = field.parentElement;
    card.addEventListener("pointermove", (event) => {
        const box = card.getBoundingClientRect();
        const x = (event.clientX - box.left) / box.width - 0.5;
        const y = (event.clientY - box.top) / box.height - 0.5;
        field.style.setProperty("--lean-x", `${(-y * LEAN).toFixed(2)}deg`);
        field.style.setProperty("--lean-y", `${(x * LEAN).toFixed(2)}deg`);
    });
    card.addEventListener("pointerleave", () => {
        field.style.removeProperty("--lean-x");
        field.style.removeProperty("--lean-y");
    });
}
