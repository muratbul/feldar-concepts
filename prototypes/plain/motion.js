// The few pictures in the grids that move. Each plays once, when it comes into sight, and then
// stands still as the picture the page was written with. They take turns, so no two ever move at
// the same time, and each is over in less than five seconds. Sage, who closes
// the page, comes in the same way and then stays lively (close.js). Visitors who ask for reduced
// motion see the finished pictures.
import { closeWithSage } from "./close.js";

const TURN_GAP = 120;
const KEY_MS = 26;
const KEY_JITTER = 18;
const READING_MS = 900;
const WORD_MS = 26;
const CHECK_MS = 280;
const ENTER = "cubic-bezier(0.16, 1, 0.3, 1)";
const DRAW = "cubic-bezier(0.45, 0, 0.2, 1)";

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

// Holds an element at the first frame until it is played, then runs to how the page has it.
function from(element, frames, options) {
    const animation = element.animate(frames, { easing: DRAW, fill: "backwards", ...options });
    animation.pause();
    return () => {
        animation.play();
        return animation.finished;
    };
}

// Ask Sage: the question is typed in the field under Sage and sent, Sage looks through the pages,
// and the answer comes in a word at a time, as in the app.
function askSage(cell) {
    const shot = cell.querySelector(".pl-shot");
    const thread = cell.querySelector(".sg-thread");
    const [asked, answer] = thread.querySelectorAll(".sg-bubble");
    const row = thread.querySelector(".sg-row");
    const field = row.querySelector(".sg-field");
    const placeholder = field.querySelector(".sg-input");
    const voice = field.querySelector(".sg-well");
    const actions = row.querySelector(".sg-actions");
    const question = asked.textContent;
    const reply = answer.textContent.match(/\s*\S+/g);
    const followUp = placeholder.textContent;

    const make = (markup) => {
        const holder = document.createElement("template");
        holder.innerHTML = markup;
        return holder.content.firstElementChild;
    };
    const typed = make('<span class="sg-typed" hidden><span></span><span class="sg-caret"></span></span>');
    const send = make('<span class="sg-send" hidden><svg class="sg-icon sg-icon--12"><use href="#sg-arrow-up" /></svg></span>');
    const status = make('<p class="sg-bubble sg-bubble--status" hidden><span class="sg-shimmer">Looking through your project</span></p>');
    placeholder.after(typed);
    voice.after(send);
    asked.after(status);

    for (const part of [asked, answer, actions]) part.hidden = true;
    placeholder.textContent = "Ask Sage anything";

    return {
        watch: field,
        async play() {
            shot.setAttribute("data-moves", "");
            await delay(250);
            placeholder.hidden = true;
            voice.hidden = true;
            typed.hidden = false;
            send.hidden = false;
            field.setAttribute("data-typing", "");
            for (const letter of question) {
                typed.firstElementChild.textContent += letter;
                await delay(KEY_MS + (Math.random() - 0.5) * KEY_JITTER);
            }
            await delay(320);
            await send.animate([{ scale: 1 }, { scale: 0.84 }, { scale: 1 }], 180).finished;

            field.removeAttribute("data-typing");
            row.hidden = true;
            asked.hidden = false;
            status.hidden = false;
            await delay(READING_MS);

            status.hidden = true;
            answer.textContent = "";
            answer.hidden = false;
            for (const word of reply) {
                answer.append(word);
                await delay(WORD_MS);
            }
            for (const part of [typed, send, status]) part.remove();
            placeholder.textContent = followUp;
            for (const part of [placeholder, voice, actions, row]) part.hidden = false;
            await delay(200);
            shot.removeAttribute("data-moves");
        },
    };
}

// The Writing record: the bar fills, the models' bars grow and the month's writing draws itself.
// The figures are never shown as anything but what they are.
function fillRecord(cell) {
    const record = cell.querySelector(".app-record-column");
    const wipe = [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }];
    const parts = [
        from(record.querySelector(".app-record-bar"), wipe, { duration: 700 }),
        ...[...record.querySelectorAll(".app-record-model-bar i")].map((bar, i) =>
            from(bar, [{ width: "0%" }, { width: bar.style.width }], { duration: 600, delay: 300 + i * 100, easing: ENTER }),
        ),
        from(record.querySelector(".app-record-lines"), wipe, { duration: 1300, delay: 450 }),
        ...[...record.querySelectorAll(".app-record-end-dot, .app-record-end-label")].map((mark) =>
            from(mark, [{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: 1680 }),
        ),
    ];
    return { watch: record.querySelector(".app-record-chart"), play: () => Promise.all(parts.map((part) => part())) };
}

// The Canvas: each link is drawn from card to card, and its label follows it.
function linkCards(cell) {
    const board = cell.querySelector(".app-board");
    const lines = [...board.querySelectorAll(".app-board-line")];
    // The links held by the chosen card come first. They are the ones with a label.
    lines.sort((a, b) => b.classList.contains("app-board-line--held") - a.classList.contains("app-board-line--held"));
    const labels = [...board.querySelectorAll(".app-board-label")];
    const parts = lines.flatMap((line, i) => {
        line.setAttribute("pathLength", "1");
        line.style.strokeDasharray = "1";
        const start = i * 170;
        const draw = from(line, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 520, delay: start });
        const label = labels[i] && from(labels[i], [{ opacity: 0 }, { opacity: 1 }], { duration: 220, delay: start + 340 });
        return label ? [draw, label] : [draw];
    });
    return { watch: cell.querySelector(".pl-shot"), play: () => Promise.all(parts.map((part) => part())) };
}

// Checks: the five run one after another. As in the app, a check reads "Not run" until it is
// completed, and the score shows no number before all five are.
function runChecks(cell) {
    const panel = cell.querySelector(".app-checks-panel");
    const statuses = [...panel.querySelectorAll(".app-checks-status")];
    const score = panel.querySelector(".app-checks-score").firstChild;
    const result = score.textContent;
    const fill = from(panel.querySelector(".app-checks-fill"), [{ width: "0%" }, { width: panel.querySelector(".app-checks-fill").style.width }], {
        duration: 650,
        easing: ENTER,
    });
    const outcomes = statuses.map((status) => status.textContent);
    for (const status of statuses) status.textContent = "Not run";
    score.textContent = "--";
    return {
        watch: panel,
        async play() {
            for (const [i, status] of statuses.entries()) {
                await delay(CHECK_MS);
                status.textContent = outcomes[i];
                status.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 });
            }
            await delay(160);
            score.textContent = result;
            await fill();
        },
    };
}

const MOVES = { sage: askSage, record: fillRecord, canvas: linkCards, checks: runChecks, close: closeWithSage };

// Pictures in one row go from left to right, and of two rows the one nearer the middle of the
// screen goes first.
const ROW = 160;

function byTurn(a, b) {
    const [first, second] = [a, b].map(({ watch }) => watch.getBoundingClientRect());
    const fromMiddle = (box) => Math.round(Math.abs(box.top + box.height / 2 - innerHeight / 2) / ROW);
    return fromMiddle(first) - fromMiddle(second) || first.left - second.left;
}

export function initMotion(root) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const inSight = new Set();
    const waiting = [];
    let busy = false;
    // Called when the picture whose turn it is leaves the screen.
    let giveUpTurn = null;

    const takeTurns = async () => {
        if (busy) return;
        busy = true;
        for (;;) {
            // One that has left the screen again waits until it is back.
            const [move] = waiting.filter((one) => inSight.has(one)).sort(byTurn);
            if (!move) break;
            waiting.splice(waiting.indexOf(move), 1);
            // It finishes out of sight if it is scrolled away, and the next need not wait for it.
            const isGone = new Promise((resolve) => {
                giveUpTurn = () => inSight.has(move) || resolve();
            });
            await Promise.race([move.play(), isGone]);
            giveUpTurn = null;
            await delay(TURN_GAP);
        }
        busy = false;
    };

    const moves = new Map();
    const observer = new IntersectionObserver(
        (entries) => {
            for (const { target, isIntersecting } of entries) {
                const move = moves.get(target);
                if (isIntersecting) inSight.add(move);
                else inSight.delete(move);
            }
            giveUpTurn?.();
            takeTurns();
        },
        { threshold: 0.6, rootMargin: "-68px 0px -8% 0px" },
    );
    for (const cell of root.querySelectorAll("[data-move]")) {
        const move = MOVES[cell.dataset.move](cell);
        moves.set(move.watch, move);
        waiting.push(move);
        observer.observe(move.watch);
    }
}
