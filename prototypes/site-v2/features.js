// The whole workspace screen: each key and its entry are one feature, and one feature at a
// time is lit. Pointing at a key or an entry, or tapping a key, lights it: the key lifts and
// the entry stands out while the others step back. The light stays on the last feature
// lit until another is chosen; crossing the space between keys or leaving the screen
// changes nothing, so the light never jumps back to an earlier key. A tap on a narrow
// screen also brings the entry into view. The keys are pictures; the entries carry the words.
export function linkFeatures(card) {
    const entries = new Map([...card.querySelectorAll(".sx-feature")].map((entry) => [entry.dataset.feature, entry]));
    const listeners = new Set();
    let lit = null;

    const light = (feature) => {
        if (feature === lit) return;
        lit = feature;
        for (const [name, entry] of entries) entry.toggleAttribute("data-lit", name === lit);
        for (const key of card.querySelectorAll(".sx-key")) key.toggleAttribute("data-lit", key.dataset.feature === lit);
        card.setAttribute("data-some-lit", "");
        for (const listener of listeners) listener(lit);
    };

    const choose = (feature) => {
        light(feature);
        const entry = entries.get(feature);
        const box = entry.getBoundingClientRect();
        if (box.top < 0 || box.bottom > window.innerHeight) {
            const smooth = window.matchMedia("(prefers-reduced-motion: no-preference)").matches;
            entry.scrollIntoView({ block: "nearest", behavior: smooth ? "smooth" : "auto" });
        }
    };

    for (const [feature, entry] of entries) entry.addEventListener("pointerenter", () => light(feature));

    // The CSS keys, where WebGL2 is missing: they are elements, so they take the pointer.
    for (const key of card.querySelectorAll(".sx-key")) {
        key.addEventListener("pointerenter", () => light(key.dataset.feature));
        key.addEventListener("click", () => choose(key.dataset.feature));
    }

    return {
        light,
        choose,
        onChange(listener) {
            listeners.add(listener);
        },
    };
}
