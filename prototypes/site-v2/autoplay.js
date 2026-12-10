// The hero plays itself until the visitor takes over: it presses the sample editor's own
// controls in turn, as a writer would, through each thing to try, then puts every page back
// and plays again. It waits while the hero is off screen, the tab is hidden or focus is
// elsewhere on the page, never runs for visitors who ask for reduced motion, and stops for
// good the first time the visitor presses, clicks or types in the hero, leaving the editor
// wherever it was.
const PAUSE = { look: 1300, menu: 650, read: 2200, linger: 3800 };
const STATE_TIMEOUT = 15000;
const REACH_STEP = 120;

// Each step presses something, waits for the view to reach a state, or rests.
const press = (selector) => ({ press: selector });
const until = (view, state) => ({ view, state });
const rest = (milliseconds) => ({ rest: milliseconds });
const open = (part) => [press(`[role="tab"][data-part="${part}"]`), rest(PAUSE.look)];

const rewrite = (part, group, name) => [
    ...open(part),
    press(`[data-view="${part}"] [data-define]`),
    rest(PAUSE.menu),
    press(`[data-view="${part}"] [data-group="${group}"]`),
    rest(PAUSE.menu),
    press(`[data-view="${part}"] [data-rewrite="${name}"]`),
    until(part, "rewritten"),
    rest(PAUSE.read),
    press(`[data-view="${part}"] [data-apply]`),
    rest(PAUSE.read),
];

const SCRIPT = [
    ...rewrite("rewrite", "polish", "tighten"),
    ...rewrite("essay", "polish", "clarify"),
    ...open("continue"),
    press('[data-view="continue"] [data-choice="accept"]'),
    rest(PAUSE.read),
    ...open("plan"),
    press('[data-view="plan"] [data-generate]'),
    until("plan", "planned"),
    rest(PAUSE.read),
    press('[data-view="plan"] [data-draft-page]'),
    until("plan", "drafted"),
    rest(PAUSE.read),
    ...open("record"),
    rest(PAUSE.linger),
];

// The pages the script changes, put back before it plays again.
const PARTS_TO_RESET = ["rewrite", "essay", "continue", "plan"];

export function autoplay(hero) {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) return;

    let stopped = false;
    let onScreen = false;

    new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
    }, { threshold: 0.35 }).observe(hero);

    // A keyboard visitor elsewhere on the page keeps their place: the hero waits while focus
    // is outside it, since playing moves focus to the controls it presses.
    const focusFree = () => document.activeElement === document.body || hero.contains(document.activeElement);
    const canRun = () => onScreen && document.visibilityState === "visible" && focusFree();
    const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

    // Resolves once the hero may play, looking again every quarter second while it waits;
    // never resolves once the visitor has taken over.
    const gate = async () => {
        while (stopped || !canRun()) {
            if (stopped) return new Promise(() => {});
            await delay(250);
        }
    };

    const takeOver = (event) => {
        if (!event.isTrusted) return;
        stopped = true;
        hero.removeAttribute("data-autoplay");
    };
    for (const type of ["pointerdown", "keydown"]) hero.addEventListener(type, takeOver, { capture: true });

    const sleep = async (milliseconds) => {
        let left = milliseconds;
        while (left > 0) {
            await gate();
            const slice = Math.min(left, 200);
            await delay(slice);
            left -= slice;
        }
    };

    // Only time spent playing counts toward the limit: a hidden tab slows the editor's own
    // timers, and the hero may wait off screen for as long as the visitor reads elsewhere.
    const reach = async (part, state) => {
        const view = hero.querySelector(`[data-view="${part}"]`);
        let played = 0;
        while (view.dataset.state !== state) {
            if (played > STATE_TIMEOUT) {
                throw new Error(`The ${part} page never reached ${state}; it is ${view.dataset.state}`);
            }
            await sleep(REACH_STEP);
            played += REACH_STEP;
        }
    };

    const pressControl = async (selector) => {
        await gate();
        const control = hero.querySelector(selector);
        if (!control) throw new Error(`The hero has no ${selector} to press`);
        control.click();
    };

    const putBack = () => {
        const reset = hero.querySelector("[data-reset]");
        for (const part of PARTS_TO_RESET) {
            hero.querySelector(`[role="tab"][data-part="${part}"]`).click();
            if (!reset.hidden) reset.click();
        }
    };

    const play = async () => {
        hero.setAttribute("data-autoplay", "");
        while (!stopped) {
            for (const step of SCRIPT) {
                if (stopped) return;
                if (step.press) await pressControl(step.press);
                else if (step.view) await reach(step.view, step.state);
                else await sleep(step.rest);
            }
            await gate();
            putBack();
        }
    };

    play();
}
