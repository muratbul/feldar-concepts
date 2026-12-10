// Instruct on the sample essay, worked through as the app does it
// (docs/seo/app-ui/production-voice-library-spec.md, section 2). A sentence is selected and
// the dark composer is open over it with three suggested edits. A suggestion fills the field
// and the composer grows its toolbar; Send closes the composer and the rewrite streams into
// the card that every rewrite uses, titled Instruct. Apply puts the new words on the page,
// the bin keeps the writer's own. The field takes only the prepared suggestions, so the
// sample never pretends to answer an instruction it has not prepared.
import { streamNodes } from "../editor-hero/editor-hero.js";

const STATUS = {
    composing: "A sentence of the sample essay is selected. Pick a suggested edit, then send it.",
    ready: "The edit is in the field. Press Send.",
    rewriting: "Feldar is rewriting the sentence.",
    rewritten: "The new words are marked. Apply them, or press the bin to keep your own.",
    applied: "Applied. The page now has the new sentence.",
};

export function initInstruct(card) {
    const piece = card.querySelector("[data-instruct]");
    const composer = piece.querySelector("[data-composer]");
    const field = composer.querySelector("[data-instruction]");
    const model = composer.querySelector("[data-model]");
    const send = composer.querySelector("[data-send]");
    const suggestions = composer.querySelector("[data-suggestions]");
    const passage = piece.querySelector("[data-passage]");
    const rewrite = piece.querySelector("[data-card]");
    const rewriteText = rewrite.querySelector("[data-card-text]");
    const rewriteFoot = rewrite.querySelector("[data-card-foot]");
    const status = card.querySelector("[data-instruct-status]");
    const resetButton = card.querySelector("[data-instruct-reset]");
    const ownWords = passage.textContent;
    let chosen = null;
    let run = new AbortController();

    const setState = (state) => {
        piece.dataset.state = state;
        status.textContent = STATUS[state];
        resetButton.hidden = state === "composing";
        composer.hidden = state !== "composing" && state !== "ready";
    };

    // With text in its field the composer drops its suggestions and shows its toolbar (2.5).
    const setExpanded = (expanded) => {
        composer.toggleAttribute("data-expanded", expanded);
        suggestions.hidden = expanded;
        model.hidden = !expanded;
        send.disabled = !expanded;
    };

    const compose = () => {
        run.abort();
        run = new AbortController();
        chosen = null;
        field.value = "";
        rewrite.hidden = true;
        setExpanded(false);
        setState("composing");
    };

    const choose = (name) => {
        chosen = piece.querySelector(`template[data-result="${name}"]`);
        field.value = chosen.dataset.instruction;
        setExpanded(true);
        setState("ready");
        send.focus();
    };

    const sendInstruction = async () => {
        const { signal } = run;
        rewriteText.textContent = "";
        rewriteFoot.hidden = true;
        rewrite.hidden = false;
        setState("rewriting");
        if (!(await streamNodes(rewriteText, chosen.content.childNodes, signal))) return;
        rewriteFoot.hidden = false;
        setState("rewritten");
        rewriteFoot.querySelector("[data-apply]").focus();
    };

    const keepOwnWords = () => {
        passage.textContent = ownWords;
        compose();
        suggestions.querySelector("button").focus();
    };

    const apply = () => {
        passage.replaceChildren(...rewriteText.childNodes);
        rewrite.hidden = true;
        setState("applied");
    };

    composer.addEventListener("submit", (event) => {
        event.preventDefault();
        if (chosen) sendInstruction();
    });

    piece.addEventListener("click", (event) => {
        const suggestion = event.target.closest("[data-suggestion]");
        if (suggestion) choose(suggestion.dataset.suggestion);
        else if (event.target.closest("[data-apply]")) apply();
        else if (event.target.closest("[data-keep]")) keepOwnWords();
    });

    // Escape steps back as in the app: out of a filled field, or out of a rewrite, which
    // keeps the writer's own words.
    piece.addEventListener("keydown", (event) => {
        if (event.key !== "Escape") return;
        if (piece.dataset.state === "ready" || !rewrite.hidden) keepOwnWords();
    });

    resetButton.addEventListener("click", keepOwnWords);

    compose();
}
