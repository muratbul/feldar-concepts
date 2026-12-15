// Sage on a page of Children of the Tunnels, Feldar's example story. Each moment is prepared
// in the markup; this script moves it along the way the app does
// (docs/seo/app-ui/production-sage-spec.md). Nothing is sent. Memories has a file of its own.
import { initMemories } from "./memories.js";

// 2.7: a saying is spoken a word at a time, the first after 160ms, then every 90ms.
const SAY_FIRST_MS = 160;
const SAY_WORD_MS = 90;
// The status shows while Sage looks through the pages, then the answer streams in.
const READING_MS = 1800;
const ANSWER_WORD_MS = 26;
const FIELD_MAX_HEIGHT = 120;
// 3.1: past one line the field squares its corners.
const FIELD_TALL_PX = 28;
// The writer's typing: a key every 38ms or so, a little uneven, after a short wait.
const TYPE_KEY_MS = 38;
const TYPE_JITTER_MS = 40;
const TYPE_WAIT_MS = 500;
// Sage reads a paragraph once it is finished, then speaks.
const NOTICE_WAIT_MS = 900;
// The mark in the margin is 24px, centred on a line up to 24px tall (4.1).
const MARK_SIZE = 24;

// What Sage says, written to what the example story holds. Edrin's team left six days ago and
// the thing learned the return signal on the second night (Three Knocks, page 2); on page 3
// it copies his limp, Maren's pace and then her voice.
const ANSWER =
    "Not on the page. Until now it only copies sounds. Edrin says it learned the return signal, three knocks, on the second night (“Three Knocks”, page 2). On this page it copies his limp, then Maren’s pace, and only then her voice (“The Carrier Goes Second”, page 3).";
const SAMPLE_ENDS =
    "That is all I know about this example story. Start writing free and ask me about your own.";
// Page 2 binds one thigh and page 3 has Edrin dragging his injured leg.
const DRAFT = ["Edrin opened his eyes and pressed a hand to the cloth bound around his ", "arm", "."];
const DRAFT_FIX = "thigh";
const NOTE =
    "On page 2, Three Knocks, the cloth binds Edrin’s thigh, not his arm, and he drags that leg through this page.";
const FIXED = "Fixed. The cloth is round his thigh again.";

const STATUS = {
    ask: {
        typing: "The writer is typing a question for Sage.",
        asking: "The question is ready. Press the arrow to send it to Sage.",
        reading: "Sage is looking through the story’s pages.",
        answered: "Sage answered beside the page and named the pages it read.",
    },
    follow: {
        writing: "Follow me is on. The writer finishes a paragraph.",
        reading: "Sage reads the finished paragraph against the pages before it.",
        noticed: "Sage noticed a detail that clashes with an earlier page.",
        fixed: "Fixed. The paragraph matches page 2 again.",
        later: "Sage kept its note in the margin. Press it to read it again.",
        open: "Sage’s note, kept for later. Fix it from here when you are ready.",
        quiet: "Sage will not mention this again.",
    },
    memories: {
        menu: "Sage’s menu opens, and Memories shows what Sage remembers.",
        open: "What Sage remembers about the story, by day. Forget one, or stop Sage learning.",
    },
};

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const pause = (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, reducedMotion.matches ? 0 : milliseconds));

const keyPause = () => pause(TYPE_KEY_MS + Math.random() * TYPE_JITTER_MS - TYPE_JITTER_MS / 2);

const wordsOf = (text) => text.match(/\s*\S+\s*/g) ?? [];

// The bubble's border-box height that holds every line up to the given word's. Lines are
// counted from where the words sit, then sized by the line height, since a word's own box
// is shorter than its line.
function heightTo(bubble, firstWord, word) {
    const style = getComputedStyle(bubble);
    const lineHeight = parseFloat(style.lineHeight);
    const lines = Math.round((word.offsetTop - firstWord.offsetTop) / lineHeight) + 1;
    const frame = ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"]
        .reduce((sum, side) => sum + parseFloat(style[side]), 0);
    return frame + lines * lineHeight;
}

// 2.7: the bubble is laid out with the whole saying from the start, so it never changes
// width; each word fades in, and the bubble opens to the lines said so far. Stops early,
// leaving what it has said, once isCurrent says the moment has moved on.
async function speak(bubble, text, isCurrent = () => true) {
    const words = wordsOf(text).map((part) => {
        const word = document.createElement("span");
        word.className = "sg-word";
        word.textContent = part;
        return word;
    });
    bubble.style.height = "";
    bubble.replaceChildren(...words);
    if (reducedMotion.matches) {
        for (const word of words) word.classList.add("is-said");
        return;
    }
    const [firstWord] = words;
    bubble.style.height = `${heightTo(bubble, firstWord, firstWord)}px`;
    await pause(SAY_FIRST_MS);
    for (const word of words) {
        if (!isCurrent()) return;
        word.classList.add("is-said");
        bubble.style.height = `${heightTo(bubble, firstWord, word)}px`;
        await pause(SAY_WORD_MS);
    }
    bubble.style.height = "";
}

// An answer streams in as it arrives, with no per-word animation (2.6).
async function stream(target, text, isCurrent) {
    target.textContent = "";
    if (reducedMotion.matches) {
        target.textContent = text;
        return;
    }
    for (const word of wordsOf(text)) {
        if (!isCurrent()) return;
        target.append(word);
        await pause(ANSWER_WORD_MS);
    }
}

// Types text into the given text nodes in turn, a key at a time, the caret following.
// Returns false if the moment moved on before it finished.
async function type(nodes, texts, isCurrent) {
    for (const [index, text] of texts.entries()) {
        const node = nodes[index];
        if (reducedMotion.matches) {
            node.textContent = text;
            continue;
        }
        for (const character of text) {
            if (!isCurrent()) return false;
            node.textContent += character;
            await keyPause();
        }
    }
    return isCurrent();
}

const caret = () => {
    const mark = document.createElement("span");
    mark.className = "sg-caret";
    mark.setAttribute("aria-hidden", "true");
    return mark;
};

function fitField(input) {
    input.style.height = "auto";
    input.style.height = `${Math.min(input.scrollHeight, FIELD_MAX_HEIGHT)}px`;
    input.closest("[data-sage-form]").toggleAttribute("data-tall", input.offsetHeight > FIELD_TALL_PX);
}

function initAsk(view, setState) {
    const form = view.querySelector("[data-sage-form]");
    const input = view.querySelector("[data-sage-input]");
    const typed = view.querySelector("[data-sage-typed]");
    const send = view.querySelector("[data-sage-send]");
    const voice = view.querySelector("[data-sage-voice]");
    const asked = view.querySelector("[data-sage-asked]");
    const status = view.querySelector("[data-sage-status]");
    const answer = view.querySelector("[data-sage-answer]");
    const answerText = view.querySelector("[data-sage-answer-text]");
    const saying = view.querySelector("[data-sage-saying]");
    const actions = view.querySelector("[data-sage-actions]");
    const row = form.parentElement;
    const question = input.dataset.question;
    // Starting again ends a run; a run checks it is still current after each wait.
    let run = 0;

    // 3.3: an empty field offers dictation, a field with words in it offers Send.
    const showSendOrVoice = () => {
        const empty = input.value.trim() === "";
        send.hidden = empty;
        voice.hidden = !empty;
        fitField(input);
    };

    // The question types itself in, as the writer would, in a copy of the field's text with
    // a caret; the field then holds it, ready to send.
    const typeQuestion = async () => {
        if (view.dataset.state !== "typing" || form.hasAttribute("data-typing")) return;
        const thisRun = run;
        const text = document.createTextNode("");
        typed.replaceChildren(text, caret());
        typed.hidden = false;
        input.hidden = true;
        form.setAttribute("data-typing", "");
        voice.hidden = true;
        send.hidden = false;
        await pause(TYPE_WAIT_MS);
        const finished = await type([text], [question], () => thisRun === run);
        if (!finished) return;
        typed.hidden = true;
        input.hidden = false;
        input.value = question;
        form.removeAttribute("data-typing");
        showSendOrVoice();
        setState("asking");
    };

    input.addEventListener("input", showSendOrVoice);
    input.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
            event.preventDefault();
            form.requestSubmit();
        }
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (form.hasAttribute("data-typing") || input.value.trim() === "") return;

        if (view.dataset.state === "answered") {
            input.value = "";
            showSendOrVoice();
            saying.hidden = false;
            await speak(saying, SAMPLE_ENDS);
            return;
        }

        const thisRun = ++run;
        asked.textContent = input.value.trim();
        asked.hidden = false;
        setState("reading");
        row.hidden = true;
        status.hidden = false;
        await pause(READING_MS);
        if (thisRun !== run) return;
        status.hidden = true;
        answer.hidden = false;
        await stream(answerText, ANSWER, () => thisRun === run);
        if (thisRun !== run) return;
        input.value = "";
        input.placeholder = "Follow up";
        showSendOrVoice();
        actions.hidden = false;
        row.hidden = false;
        setState("answered");
    });

    view.querySelector("[data-sage-copy]").addEventListener("click", () => navigator.clipboard.writeText(ANSWER));

    const reset = () => {
        run += 1;
        input.value = "";
        input.placeholder = "Ask Sage anything";
        input.hidden = false;
        typed.hidden = true;
        form.removeAttribute("data-typing");
        for (const part of [asked, status, answer, saying, actions]) part.hidden = true;
        answerText.textContent = "";
        row.hidden = false;
        showSendOrVoice();
        setState("typing");
    };

    return { typeQuestion, reset, isWaiting: () => view.dataset.state === "asking", send: () => form.requestSubmit() };
}

function initFollow(view, column, setState) {
    const draft = column.querySelector("[data-sage-draft]");
    const note = view.querySelector("[data-sage-note]");
    const noticeActions = view.querySelector("[data-sage-notice-actions]");
    const saying = view.querySelector("[data-sage-follow-saying]");
    const mark = view.querySelector("[data-sage-mark]");
    const card = view.querySelector("[data-sage-card]");
    view.querySelector("[data-sage-card-note]").textContent = NOTE;
    let about = null;
    // Leaving the mode or starting again ends a run; a run checks it is still current.
    let run = 0;

    // 4.1: the mark sits 8px right of the column, on the line its note is about.
    const placeMark = () => {
        if (!about) return;
        const lineBox = about.getClientRects()[0];
        if (!lineBox) return;
        const top = Math.round(lineBox.top - column.getBoundingClientRect().top + Math.min(lineBox.height, MARK_SIZE) / 2 - MARK_SIZE / 2);
        column.style.setProperty("--sg-mark-top", `${top}px`);
    };

    const write = async () => {
        if (view.dataset.state !== "writing") return;
        const thisRun = ++run;
        const isCurrent = () => thisRun === run;
        const before = document.createTextNode("");
        about = document.createElement("span");
        about.className = "sg-about";
        const after = document.createTextNode("");
        draft.replaceChildren(before, about, after, caret());
        draft.hidden = false;
        for (const part of [note, noticeActions, saying, mark, card]) part.hidden = true;
        await pause(TYPE_WAIT_MS);
        if (!(await type([before, about, after], DRAFT, isCurrent))) return;
        draft.querySelector(".sg-caret")?.remove();
        setState("reading");
        await pause(NOTICE_WAIT_MS);
        if (!isCurrent()) return;
        setState("noticed");
        note.hidden = false;
        await speak(note, NOTE, isCurrent);
        if (!isCurrent()) return;
        noticeActions.hidden = false;
    };

    const setOpen = (open) => {
        card.hidden = !open;
        mark.setAttribute("aria-expanded", String(open));
        if (open) mark.removeAttribute("data-unseen");
        setState(open ? "open" : "later");
    };

    const fix = async () => {
        const thisRun = ++run;
        about.textContent = DRAFT_FIX;
        about.classList.add("is-fixed");
        for (const part of [note, noticeActions, mark, card]) part.hidden = true;
        setState("fixed");
        saying.hidden = false;
        await speak(saying, FIXED, () => thisRun === run);
    };

    view.querySelector("[data-sage-fix]").addEventListener("click", fix);
    view.querySelector("[data-sage-card-fix]").addEventListener("click", fix);
    view.querySelector("[data-sage-later]").addEventListener("click", () => {
        note.hidden = true;
        noticeActions.hidden = true;
        placeMark();
        mark.hidden = false;
        setState("later");
    });
    view.querySelector("[data-sage-quiet]").addEventListener("click", () => {
        note.hidden = true;
        noticeActions.hidden = true;
        setState("quiet");
    });
    mark.addEventListener("click", () => setOpen(card.hidden));

    new ResizeObserver(placeMark).observe(column);

    const reset = () => {
        run += 1;
        draft.replaceChildren();
        about = null;
        for (const part of [note, noticeActions, saying, mark, card]) part.hidden = true;
        mark.setAttribute("aria-expanded", "false");
        mark.setAttribute("data-unseen", "");
        setState("writing");
    };

    // Leaving Follow me hides the draft, which belongs to it; coming back finishes or
    // starts it again.
    const leave = () => {
        draft.hidden = true;
        if (["writing", "reading"].includes(view.dataset.state)) reset();
    };

    const enter = () => {
        if (draft.childNodes.length) draft.hidden = false;
        write();
    };

    return { enter, leave, reset: () => { reset(); write(); } };
}

export function initSage(root) {
    const tabs = [...root.querySelectorAll("[data-sage-mode]")];
    const views = new Map([...root.querySelectorAll("[data-sage-view]")].map((view) => [view.dataset.sageView, view]));
    const column = root.querySelector("[data-sage-column]");
    const stage = root.querySelector("[data-sage-stage]");
    const statusLine = root.querySelector("[data-sage-status-line]");
    const resetButton = root.querySelector("[data-sage-reset]");
    const firstStates = new Map([...views].map(([mode, view]) => [mode, view.dataset.state]));
    let mode = tabs.find((tab) => tab.getAttribute("aria-selected") === "true").dataset.sageMode;
    let inView = false;

    const showState = () => {
        const view = views.get(mode);
        statusLine.textContent = STATUS[mode][view.dataset.state];
        resetButton.hidden = view.dataset.state === firstStates.get(mode);
    };

    const stateSetter = (view) => (state) => {
        view.dataset.state = state;
        if (view.dataset.sageView === mode) showState();
    };

    const ask = initAsk(views.get("ask"), stateSetter(views.get("ask")));
    const memories = initMemories(views.get("memories"), stage, stateSetter(views.get("memories")));
    const follow = initFollow(views.get("follow"), column, stateSetter(views.get("follow")));
    const resets = {
        ask: () => {
            ask.reset();
            ask.typeQuestion();
        },
        follow: follow.reset,
        memories: memories.reset,
    };

    const select = (tab) => {
        const leaving = mode;
        mode = tab.dataset.sageMode;
        for (const other of tabs) {
            const selected = other === tab;
            other.setAttribute("aria-selected", String(selected));
            other.tabIndex = selected ? 0 : -1;
        }
        for (const [name, view] of views) view.hidden = name !== mode;
        if (leaving === "follow" && mode !== "follow") follow.leave();
        if (leaving === "memories" && mode !== "memories") memories.leave();
        if (mode === "follow") follow.enter();
        if (mode === "memories" && leaving !== "memories") memories.enter();
        if (mode === "ask") ask.typeQuestion();
        showState();
    };

    for (const tab of tabs) tab.addEventListener("click", () => select(tab));
    tabs[0].parentElement.addEventListener("keydown", (event) => {
        const move = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key];
        if (!move) return;
        event.preventDefault();
        const next = tabs[(tabs.indexOf(document.activeElement) + move + tabs.length) % tabs.length];
        next.focus();
        select(next);
    });

    resetButton.addEventListener("click", () => {
        resets[mode]();
        showState();
    });

    // The question is typed once the page is mostly in view.
    new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        if (inView && mode === "ask") ask.typeQuestion();
    }, { threshold: 0.5 }).observe(stage);

    // While a typed question waits and the page is in view, Enter sends it, as it would from
    // the field, unless the writer is in another field or on a control that Enter presses.
    document.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.defaultPrevented) return;
        if (!inView || mode !== "ask" || !ask.isWaiting()) return;
        const active = document.activeElement;
        if (active && active !== document.body && active.matches("input, textarea, select, button, a, [contenteditable], [role='tab']")) return;
        event.preventDefault();
        ask.send();
    });

    fitField(root.querySelector("[data-sage-input]"));
    showState();
}
