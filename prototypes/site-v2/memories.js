// Memories in the Sage section. Choosing it opens Sage's menu, presses Memories and shows what
// Sage remembers about the example story, as the app's Settings do: by day, the latest first.
// From there it is the visitor's: forget one, close a day, stop Sage learning, or clear the
// lot, which asks first. Nothing is saved, and Start again brings everything back.
const MENU_MS = 1300;
const PRESS_MS = 240;
const FORGET_MS = 220;

const STORY = "Children of the Tunnels";
const KEPT = "Notes you asked it to keep stay. This can’t be undone.";
const CLEAR = {
    story: {
        title: `Clear what Sage learned about “${STORY}”?`,
        text: `Sage forgets its notes on this story. ${KEPT}`,
        confirm: "Clear",
        done: `Sage forgot what it learned about “${STORY}”.`,
    },
    all: {
        title: "Clear everything Sage learned?",
        text: `Sage forgets its notes on all your stories. ${KEPT}`,
        confirm: "Clear all",
        done: "Sage forgot everything it learned about your stories.",
    },
};

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const pause = (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, reducedMotion.matches ? 0 : milliseconds));

export function initMemories(view, stage, setState) {
    const menu = view.querySelector("[data-memories-menu]");
    const open = view.querySelector("[data-memories-open]");
    const panel = view.querySelector("[data-memories]");
    const learn = view.querySelector("[data-memories-learn]");
    const clear = view.querySelector("[data-memories-clear]");
    const clearMenu = view.querySelector("[data-memories-clear-menu]");
    const list = view.querySelector("[data-memories-list]");
    const notice = view.querySelector("[data-memories-notice]");
    const dialog = view.querySelector("[data-memories-dialog]");
    const confirm = view.querySelector("[data-memories-confirm]");
    const full = list.innerHTML;
    let clearing = null;
    // Leaving or starting again ends a run; a run checks it is still current.
    let run = 0;

    const memories = () => [...list.querySelectorAll("[data-memory]:not([data-forgotten])")];

    // The page gives way to Settings in the window while this is open (sage.css).
    const showPanel = (shown) => {
        menu.hidden = shown;
        panel.hidden = !shown;
        stage.toggleAttribute("data-settings", shown);
        setState(shown ? "open" : "menu");
    };

    const showCount = () => {
        const left = memories().length;
        list.querySelector("[data-memories-empty]").hidden = left > 0;
        clear.disabled = left === 0;
    };

    const enter = async () => {
        if (view.dataset.state === "open") {
            stage.setAttribute("data-settings", "");
            return;
        }
        const thisRun = ++run;
        await pause(MENU_MS);
        if (thisRun !== run) return;
        open.classList.add("is-active");
        await pause(PRESS_MS);
        if (thisRun !== run) return;
        open.classList.remove("is-active");
        showPanel(true);
    };

    const leave = () => {
        run += 1;
        open.classList.remove("is-active");
        stage.removeAttribute("data-settings");
    };

    const setClearMenu = (shown) => {
        clearMenu.hidden = !shown;
        clear.setAttribute("aria-expanded", String(shown));
    };

    const closeDialog = () => {
        dialog.hidden = true;
        clear.focus({ preventScroll: true });
    };

    const forget = async (memory) => {
        const all = memories();
        const at = all.indexOf(memory);
        const next = all[at + 1] ?? all[at - 1];
        const thisRun = run;
        memory.style.height = `${memory.offsetHeight}px`;
        memory.dataset.forgotten = "";
        // The height is laid out before it goes, so it closes from there.
        void memory.offsetHeight;
        memory.style.height = "0px";
        notice.textContent = "Sage forgot that.";
        (next?.querySelector("[data-memory-forget]") ?? learn).focus({ preventScroll: true });
        await pause(FORGET_MS);
        if (thisRun !== run) return;
        const day = memory.closest("[data-memories-day]");
        memory.remove();
        if (!day.querySelector("[data-memory]")) day.remove();
        showCount();
    };

    open.addEventListener("click", () => {
        run += 1;
        open.classList.remove("is-active");
        showPanel(true);
    });

    learn.addEventListener("click", () => {
        learn.setAttribute("aria-checked", String(learn.getAttribute("aria-checked") !== "true"));
    });

    list.addEventListener("click", (event) => {
        const forgetButton = event.target.closest("[data-memory-forget]");
        if (forgetButton) {
            const memory = forgetButton.closest("[data-memory]");
            if (!("forgotten" in memory.dataset)) forget(memory);
            return;
        }
        const day = event.target.closest(".sg-day-name");
        if (!day) return;
        const shown = day.getAttribute("aria-expanded") !== "true";
        day.setAttribute("aria-expanded", String(shown));
        day.nextElementSibling.hidden = !shown;
    });

    clear.addEventListener("click", () => setClearMenu(clearMenu.hidden));
    clearMenu.addEventListener("click", (event) => {
        const choice = event.target.closest("[data-memories-clear-what]");
        if (!choice) return;
        clearing = CLEAR[choice.dataset.memoriesClearWhat];
        setClearMenu(false);
        view.querySelector("[data-memories-dialog-title]").textContent = clearing.title;
        view.querySelector("[data-memories-dialog-text]").textContent = clearing.text;
        confirm.textContent = clearing.confirm;
        dialog.hidden = false;
        view.querySelector("[data-memories-keep]").focus({ preventScroll: true });
    });
    // A press anywhere else puts the menu away.
    document.addEventListener("pointerdown", (event) => {
        if (!event.target.closest(".sg-clear")) setClearMenu(false);
    });

    view.querySelector("[data-memories-keep]").addEventListener("click", closeDialog);
    confirm.addEventListener("click", () => {
        for (const day of list.querySelectorAll("[data-memories-day]")) day.remove();
        notice.textContent = clearing.done;
        dialog.hidden = true;
        showCount();
        learn.focus({ preventScroll: true });
    });
    panel.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
            if (!dialog.hidden) closeDialog();
            else if (!clearMenu.hidden) {
                setClearMenu(false);
                clear.focus({ preventScroll: true });
            }
            return;
        }
        // The dialog keeps the focus until it is answered.
        if (event.key === "Tab" && !dialog.hidden) {
            event.preventDefault();
            const buttons = [...dialog.querySelectorAll("button")];
            buttons[(buttons.indexOf(document.activeElement) + 1) % buttons.length].focus();
        }
    });

    const reset = () => {
        run += 1;
        list.innerHTML = full;
        notice.textContent = "";
        learn.setAttribute("aria-checked", "true");
        setClearMenu(false);
        dialog.hidden = true;
        showCount();
        showPanel(false);
        enter();
    };

    return { enter, leave, reset };
}
