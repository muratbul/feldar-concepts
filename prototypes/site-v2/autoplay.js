// The hero plays itself as if someone were at work in Feldar: a drawn mouse (pointer.js) types,
// drags a selection, opens the app's own menus and moves between pages through the sidebar,
// the More menu and the Library, then starts over. It waits while the window is off screen or
// the tab is hidden and can be paused. Picking a scene from the list plays from that scene. The
// first press inside the window hands it to the visitor, who can press play to have it back.
// Visitors who ask for reduced motion see it still until they press play.
import { seenBottom } from "../editor-hero/editor-hero.js";
import { createPointer } from "./pointer.js";

const REACH_LIMIT = 15000;
const LONGEST_FRAME = 50;
const WAKE_CHECK = 200;
const SCROLL_MARGIN = 28;
const SCROLL_INTO_VIEW = 480;
// A drag over words is slower than a plain move, since its maker is reading them.
const DRAG_PACE = 1.8;
const LETTER = { least: 26, most: 62, pause: 170 };

const ORDER = ["rewrite", "continue", "plan", "record", "essay"];
// Thrown through a scene when another takes its place or the visitor takes the window.
const INTERRUPTED = Symbol("interrupted");

const between = (least, most) => least + Math.random() * (most - least);
const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function rewriteWith(writer, part, group, name) {
    await writer.select(part);
    await writer.rest(450);
    await writer.press("[data-define]");
    await writer.rest(260);
    await writer.press(`[data-group="${group}"]`);
    await writer.rest(260);
    await writer.press(`[data-rewrite="${name}"]`);
    await writer.drift();
    await writer.reach("rewritten");
    await writer.rest(1500);
    await writer.press("[data-apply]");
    await writer.drift();
    await writer.rest(1300);
}

// How each scene is reached from the one before it, then the work done there.
const SCENES = {
    rewrite: {
        async open(writer) {
            await writer.openLibrary();
            writer.stage.reset();
            writer.stage.expect("rewrite");
            writer.stage.prepare("rewrite");
            await writer.press('.app-pinned[data-open-project="Children of the Tunnels"]');
        },
        async work(writer) {
            await writer.rest(700);
            await writer.type("rewrite");
            await writer.rest(700);
            await rewriteWith(writer, "rewrite", "polish", "tighten");
        },
    },
    continue: {
        open: (writer) => writer.press('[data-chapter-row][data-open-part="continue"]'),
        async work(writer) {
            await writer.rest(600);
            await writer.type("continue");
            await writer.rest(600);
            await writer.press("[data-caret-open]");
            await writer.rest(450);
            await writer.press('[data-intent="continue"]');
            await writer.drift();
            await writer.reach("pending");
            await writer.rest(1500);
            await writer.press('[data-choice="accept"]');
            await writer.drift();
            await writer.rest(1100);
        },
    },
    plan: {
        open: (writer) => writer.press('[data-chapter-row][data-open-part="plan"]'),
        async work(writer) {
            await writer.rest(700);
            await writer.press("[data-scenes-toggle]");
            await writer.rest(500);
            await writer.press("[data-generate]");
            await writer.drift();
            await writer.reach("planned");
            await writer.rest(500);
            await writer.pointAt(".app-scene-entry:nth-child(1) .app-scene-text");
            await writer.rest(700);
            await writer.pointAt(".app-scene-entry:nth-child(2) .app-scene-text");
            await writer.scroll(".app-scenes-list", 190, 1100);
            await writer.rest(700);
            await writer.press("[data-draft-page]");
            await writer.drift();
            await writer.reach("drafted");
            await writer.rest(900);
            await writer.pointAt("[data-draft]");
            await writer.scroll(".app-scroll", 220, 1600);
            await writer.rest(1000);
        },
    },
    record: {
        async open(writer) {
            await writer.press("[data-more]");
            await writer.rest(450);
            await writer.press('[data-options-menu] [data-open-part="record"]');
        },
        async work(writer) {
            await writer.pointAt(".app-record-headline");
            await writer.rest(1600);
            await writer.scroll(".app-record", 440, 1900);
            await writer.rest(2000);
            await writer.scroll(".app-record", -440, 900);
        },
    },
    essay: {
        async open(writer) {
            await writer.press("[data-record-back]");
            await writer.rest(500);
            await writer.openLibrary();
            await writer.press('.app-continue[data-open-project="Ten Rivers"]');
        },
        async work(writer) {
            await writer.rest(1100);
            await rewriteWith(writer, "essay", "polish", "clarify");
        },
    },
};

function caretAt(x, y) {
    if (document.caretPositionFromPoint) {
        const caret = document.caretPositionFromPoint(x, y);
        return caret && { node: caret.offsetNode, offset: caret.offset };
    }
    const range = document.caretRangeFromPoint?.(x, y);
    return range && { node: range.startContainer, offset: range.startOffset };
}

export function autoplay({ hero, stage, desktop, button }) {
    const app = hero.querySelector(".app");
    const status = hero.querySelector("[data-status]");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let playing = false;
    let onScreen = false;
    let run = 0;

    new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
    }, { threshold: 0.35 }).observe(desktop);

    const canRun = () => playing && onScreen && document.visibilityState === "visible";

    // Every wait of a scene goes through here: it holds while the hero is paused or out of
    // sight, and ends the scene if another has begun.
    const gate = async (mine) => {
        while (mine === run && !canRun()) await delay(WAKE_CHECK);
        if (mine !== run) throw INTERRUPTED;
    };

    let last = 0;
    const tick = async () => {
        const mine = run;
        const held = !canRun();
        await gate(mine);
        if (held || !last) last = performance.now();
        await new Promise((resolve) => requestAnimationFrame(resolve));
        if (mine !== run) throw INTERRUPTED;
        const now = performance.now();
        const passed = Math.min(LONGEST_FRAME, now - last);
        last = now;
        return passed;
    };

    // While a selection is dragged, the browser paints what the mouse has passed.
    let dragged = null;
    const paint = window.CSS?.highlights ? new Highlight() : null;
    if (paint) CSS.highlights.set("app-selection", paint);

    const dragTo = (x, y) => {
        const caret = caretAt(x, y);
        if (!paint || caret?.node !== dragged) return;
        const range = document.createRange();
        range.setStart(dragged, 0);
        range.setEnd(dragged, caret.offset);
        paint.clear();
        paint.add(range);
    };

    const pointer = createPointer({
        layer: desktop,
        app,
        tick,
        onMove(x, y) {
            stage.pointerAt(x, y);
            if (dragged) dragTo(x, y);
        },
    });

    const startDrag = (text) => {
        dragged = text;
        pointer.hold(true);
        hero.setAttribute("data-dragging", "");
    };

    const endDrag = () => {
        dragged = null;
        paint?.clear();
        pointer.hold(false);
        hero.removeAttribute("data-dragging");
    };

    const rest = async (milliseconds) => {
        const mine = run;
        let left = milliseconds * between(0.85, 1.15);
        while (left > 0) {
            await gate(mine);
            const slice = Math.min(left, WAKE_CHECK);
            await delay(slice);
            left -= slice;
        }
        await gate(mine);
        last = 0;
    };

    const isSeen = (element) => element.getClientRects().length > 0;
    const view = () => hero.querySelector(`[data-view="${hero.dataset.part}"]`);

    // A control of the page in hand, or of the window round it.
    const find = (selector) => {
        const found = [...view().querySelectorAll(selector), ...app.querySelectorAll(selector)];
        if (found.length === 0) throw new Error(`The hero has no ${selector}`);
        return found.find(isSeen) ?? found[0];
    };

    const scrollBy = async (scroller, distance, milliseconds) => {
        const from = scroller.scrollTop;
        let spent = 0;
        while (spent < milliseconds) {
            spent += await tick();
            const t = Math.min(1, spent / milliseconds);
            scroller.scrollTop = from + distance * t * t * (3 - 2 * t);
            pointer.look();
        }
    };

    // Scrolls the window's own page until the element is in it, before the mouse sets off. One
    // too tall to fit is brought in by its top.
    const bringIn = async (element) => {
        for (let scroller = element.parentElement; scroller !== app; scroller = scroller.parentElement) {
            if (scroller.scrollHeight <= scroller.clientHeight || getComputedStyle(scroller).overflowY !== "auto") continue;
            const box = element.getBoundingClientRect();
            const room = scroller.getBoundingClientRect();
            const above = box.top - room.top - SCROLL_MARGIN;
            const below = box.bottom - seenBottom(room) + SCROLL_MARGIN;
            const distance = above < 0 ? above : Math.min(Math.max(below, 0), above);
            // The window is zoomed, and it scrolls in its own pixels.
            if (distance) await scrollBy(scroller, distance * (scroller.clientHeight / room.height), SCROLL_INTO_VIEW);
        }
    };

    const writer = {
        stage,
        rest,
        drift: pointer.drift,
        async pointAt(selector) {
            const target = find(selector);
            await bringIn(target);
            await pointer.to(target);
        },
        // Where the narrow layout has no such control to show, it is worked without the mouse.
        async press(selector) {
            const control = find(selector);
            if (isSeen(control)) {
                await bringIn(control);
                await pointer.to(control);
                await rest(110);
                pointer.hold(true, control);
                await rest(80);
                pointer.hold(false, control);
            }
            control.click();
            pointer.look();
        },
        async openLibrary() {
            await writer.press("[data-open-library]");
            await rest(1000);
        },
        // A Mac hides the mouse while its owner types.
        async type(part) {
            const length = stage.typedLength(part);
            await bringIn(find("[data-typed]"));
            pointer.show(false);
            for (let letters = 1; letters <= length; letters += 1) {
                stage.type(part, letters);
                const atPause = /[,.]$/.test(hero.querySelector(`[data-view="${part}"] [data-typed]`).textContent);
                await rest(atPause ? LETTER.pause : between(LETTER.least, LETTER.most));
            }
            await rest(350);
            pointer.show(true);
        },
        // Drags from the passage's first letter to its last. The words taken in are the ones
        // the mouse has passed, as the browser finds them under it.
        async select(part) {
            const passage = stage.passage(part);
            const text = passage.firstChild;
            await bringIn(passage);
            const edge = (offset, side) => () => {
                const range = document.createRange();
                range.setStart(text, side === "start" ? offset : offset - 1);
                range.setEnd(text, side === "start" ? offset + 1 : offset);
                const box = range.getBoundingClientRect();
                return { x: side === "start" ? box.left + 1 : box.right - 1, y: box.top + box.height / 2 };
            };
            await pointer.travel(edge(0, "start"));
            await rest(160);
            startDrag(text);
            await pointer.travel(edge(text.length, "end"), DRAG_PACE);
            await rest(120);
            endDrag();
            stage.select(part);
            pointer.look();
        },
        async reach(state) {
            const page = view();
            let waited = 0;
            while (page.dataset.state !== state) {
                if (waited > REACH_LIMIT) {
                    throw new Error(`The ${page.dataset.view} page never reached ${state}; it is ${page.dataset.state}`);
                }
                await rest(100);
                waited += 100;
            }
            pointer.look();
        },
        async scroll(selector, distance, milliseconds) {
            await scrollBy(find(selector), distance, milliseconds);
        },
    };

    const showButton = () => {
        button.setAttribute("aria-label", playing ? "Pause the demo" : "Play the demo");
        button.dataset.state = playing ? "playing" : "paused";
    };

    const play = async (first) => {
        run += 1;
        playing = true;
        last = 0;
        endDrag();
        hero.setAttribute("data-autoplay", "");
        status.setAttribute("aria-live", "off");
        showButton();
        stage.reset();
        stage.prepare(first);
        stage.open(first);
        pointer.show(true);

        let part = first;
        try {
            for (;;) {
                await SCENES[part].work(writer);
                part = ORDER[(ORDER.indexOf(part) + 1) % ORDER.length];
                stage.expect(part);
                stage.prepare(part);
                await SCENES[part].open(writer);
                if (hero.dataset.part !== part) stage.open(part);
            }
        } catch (reason) {
            if (reason !== INTERRUPTED) throw reason;
        }
    };

    const handOver = () => {
        run += 1;
        playing = false;
        endDrag();
        pointer.show(false);
        pointer.rest();
        hero.removeAttribute("data-autoplay");
        status.removeAttribute("aria-live");
        stage.settle();
        showButton();
    };

    const isPlayed = () => hero.hasAttribute("data-autoplay");

    app.addEventListener("pointerdown", () => isPlayed() && handOver(), { capture: true });
    hero.addEventListener("keydown", (event) => {
        const isMove = event.key.startsWith("Arrow") || event.key === "Escape";
        if (isPlayed() && (isMove || app.contains(event.target)) && event.key !== "Tab") handOver();
    }, { capture: true });
    hero.addEventListener("click", (event) => {
        const tab = event.target.closest('[role="tab"]');
        if (!tab || !isPlayed()) return;
        event.stopPropagation();
        play(tab.dataset.part);
    }, { capture: true });

    button.addEventListener("click", () => {
        if (!isPlayed()) {
            play(hero.dataset.part);
            return;
        }
        playing = !playing;
        showButton();
    });
    button.hidden = false;
    showButton();

    if (!reducedMotion.matches) play(ORDER[0]);
}
