// The word counter on the For writers page. The text is counted in the page and goes nowhere.
const WORDS_PER_PAGE = 250;
const WORDS_PER_MINUTE = 250;

const format = new Intl.NumberFormat("en-US");

function readingTime(words) {
    const minutes = Math.ceil(words / WORDS_PER_MINUTE);
    const hours = Math.floor(minutes / 60);
    return hours > 0 ? `${hours} hr ${minutes % 60} min` : `${minutes} min`;
}

export function initCounter(section) {
    const text = section.querySelector("[data-counter-text]");
    const show = (name, value) => (section.querySelector(`[data-count="${name}"]`).textContent = value);

    const count = () => {
        const words = text.value.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0;
        show("words", format.format(words));
        show("characters", format.format([...text.value].length));
        show("pages", format.format(Math.ceil(words / WORDS_PER_PAGE)));
        show("time", readingTime(words));
    };
    text.addEventListener("input", count);
    count();
}
