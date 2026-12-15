// The whole workspace screen: each key and its entry are one feature, and one feature at a
// time is lit. Pointing at a key or an entry, or tapping a key, lights it: the key lifts and
// the entry stands out while the others step back. The light stays on the last feature
// lit until another is chosen; crossing the space between keys or leaving the screen
// changes nothing, so the light never jumps back to an earlier key. The keys are pictures;
// the entries carry the words.
//
// On a phone the twelve entries would be two screens of list, so only the lit one shows,
// under the keys, with buttons to step through them (showcase.css). One is lit from the start.
const ONE_AT_A_TIME = window.matchMedia("(max-width: 760px)");

export function linkFeatures(card) {
    const entries = new Map([...card.querySelectorAll(".sx-feature")].map((entry) => [entry.dataset.feature, entry]));
    const names = [...entries.keys()];
    const count = card.querySelector("[data-feature-count]");
    const listeners = new Set();
    let lit = null;

    const light = (feature) => {
        if (feature === lit) return;
        lit = feature;
        for (const [name, entry] of entries) entry.toggleAttribute("data-lit", name === lit);
        for (const key of card.querySelectorAll(".sx-key")) key.toggleAttribute("data-lit", key.dataset.feature === lit);
        card.setAttribute("data-some-lit", "");
        count.textContent = `${names.indexOf(lit) + 1} of ${names.length}`;
        for (const listener of listeners) listener(lit);
    };

    // A tap on a tablet also brings the entry into view; on a phone it is already there.
    const choose = (feature) => {
        light(feature);
        if (ONE_AT_A_TIME.matches) return;
        const entry = entries.get(feature);
        const box = entry.getBoundingClientRect();
        if (box.top < 0 || box.bottom > window.innerHeight) {
            const smooth = window.matchMedia("(prefers-reduced-motion: no-preference)").matches;
            entry.scrollIntoView({ block: "nearest", behavior: smooth ? "smooth" : "auto" });
        }
    };

    const lightFirst = () => {
        if (ONE_AT_A_TIME.matches && !lit) light(names[0]);
    };
    ONE_AT_A_TIME.addEventListener("change", lightFirst);

    for (const button of card.querySelectorAll("[data-feature-step]")) {
        button.addEventListener("click", () => {
            const step = Number(button.dataset.featureStep);
            light(names[(names.indexOf(lit) + step + names.length) % names.length]);
        });
    }

    for (const [feature, entry] of entries) entry.addEventListener("pointerenter", () => light(feature));

    // The CSS keys, where WebGL2 is missing: they are elements, so they take the pointer. A
    // finger passing over one to scroll the page does not light it; a tap does.
    for (const key of card.querySelectorAll(".sx-key")) {
        key.addEventListener("pointerenter", (event) => event.pointerType !== "touch" && light(key.dataset.feature));
        key.addEventListener("click", () => choose(key.dataset.feature));
    }

    lightFirst();

    return {
        light,
        choose,
        onChange(listener) {
            listeners.add(listener);
            if (lit) listener(lit);
        },
    };
}
