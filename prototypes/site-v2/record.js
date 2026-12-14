// The Writing record card. The page is the editor's own record (app-pieces.js copies it in);
// this makes it count. When the card first arrives the totals count up from nothing, the bar
// fills, the model bars grow and the activity chart draws itself from Oct 1 to Oct 22. Then,
// as the visitor scrolls on past the card, the record moves on with them, down through the
// models and the chart to the evidence log, so the whole page is seen, not only its top.
// With reduced motion asked for, the record is shown complete and keeps still.
const COUNT_MS = 1400;
const ARRIVE_AT = 0.35;

function easeOut(t) {
    return 1 - (1 - t) ** 3;
}

function clamp(value) {
    return Math.min(1, Math.max(0, value));
}

const format = new Intl.NumberFormat("en-GB");

export function initRecord(section) {
    const piece = section?.querySelector(".app-piece--record");
    const column = piece?.querySelector(".app-record-column");
    if (!column) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // Every number that counts, with the value the page shows when it is complete.
    const numbers = [...column.querySelectorAll("[data-total], [data-share], [data-count-of]")].map((element) => {
        const text = element.textContent;
        return { element, value: Number(text.replace(/[^\d]/g, "")), percent: text.includes("%") };
    });
    const segments = [...column.querySelectorAll("[data-segment]")].map((element) => ({ element, grow: element.style.flexGrow }));
    const models = [...column.querySelectorAll(".app-record-model-bar i")].map((element) => ({ element, width: element.style.width }));

    const show = (share) => {
        for (const { element, value, percent } of numbers) {
            const now = Math.round(value * share);
            element.textContent = percent ? `${now}%` : format.format(now);
        }
    };

    // The record as it is before anyone has written a word.
    column.dataset.record = "waiting";
    show(0);
    for (const { element } of segments) element.style.flexGrow = "0";
    for (const { element } of models) element.style.width = "0%";

    const arrive = () => {
        column.dataset.record = "counting";
        for (const { element, grow } of segments) element.style.flexGrow = grow;
        for (const { element, width } of models) element.style.width = width;
        const start = performance.now();
        const tick = (time) => {
            const share = easeOut(clamp((time - start) / COUNT_MS));
            show(share);
            if (share < 1) requestAnimationFrame(tick);
            else column.dataset.record = "counted";
        };
        requestAnimationFrame(tick);
    };
    const watcher = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        watcher.disconnect();
        arrive();
    }, { threshold: ARRIVE_AT });
    watcher.observe(section);

    // How far down the record to show: from its top while the card sits under the bar, to
    // the foot of the evidence log as the card's foot passes a third of the way down the
    // screen. The card can go a little past the bar before the page moves, so a visitor who
    // stops on the card reads it from its top.
    let frame = 0;
    const follow = () => {
        frame = 0;
        const box = section.getBoundingClientRect();
        const startAt = 40;
        const endAt = window.innerHeight * 0.3 - box.height;
        const progress = clamp((startAt - box.top) / (startAt - endAt));
        const travel = Math.max(0, column.offsetHeight + column.offsetTop - piece.clientHeight + 24);
        column.style.transform = `translateY(${(-progress * travel).toFixed(1)}px)`;
        piece.dataset.scrolled = progress > 0.98 ? "end" : progress > 0 ? "moving" : "top";
    };
    const request = () => {
        if (!frame) frame = requestAnimationFrame(follow);
    };
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request);
    follow();
}
