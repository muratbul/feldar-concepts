// The hero's things to try, shared by the pages that mount the sample editor: each try
// dressed as a mode with the app's icon and a line on what it does, and the cards' links
// that open a try in the hero.
const ICONS = new URL("../editor-hero/app-icons.svg", import.meta.url).href;
const SVG = "http://www.w3.org/2000/svg";

const TRIES = {
    plan: {
        icon: "scenes",
        text: "An empty chapter gets five scenes to edit, and Draft Page writes a first pass from them.",
    },
    continue: {
        icon: "scribble",
        text: "Open the caret's menu and Feldar suggests the next lines. Accept them, revise them or dismiss them.",
    },
    rewrite: {
        icon: "define",
        text: "Select a passage and pick a rewrite from Polish, Deepen or Enhance. You see every change before it is kept.",
    },
    essay: {
        icon: "library",
        text: "The same editor for an essay or an article. Select a long sentence and pick Tighten, Clarify or Strengthen voice.",
    },
    record: {
        icon: "file",
        text: "See how many words you typed and how many came from Feldar, kept privately for each book.",
    },
};

function appIcon(name) {
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", "app-icon");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS(SVG, "use");
    use.setAttribute("href", `${ICONS}#${name}`);
    svg.append(use);
    return svg;
}

function span(className, ...content) {
    const element = document.createElement("span");
    element.className = className;
    element.append(...content);
    return element;
}

// The editor prototype draws its tries as plain tabs; on the site they take the mode panel.
export function dressTries(root) {
    const tablist = root.querySelector(".eh-parts");
    tablist.classList.add("sv-modes");
    for (const tab of tablist.querySelectorAll(".eh-part")) {
        const { icon, text } = TRIES[tab.dataset.part];
        tab.className = "eh-part sv-mode";
        tab.replaceChildren(
            span("sv-mode-icon", appIcon(icon)),
            span("sv-mode-name", tab.textContent),
            span("sv-mode-text", text),
        );
    }
}

// Takes each try's line out of its tab and into one place under the list, where the lines
// share a space as tall as the longest. A hero that plays itself changes try every few
// seconds, and lines opening and closing inside the list would move everything round them.
export function gatherNotes(root) {
    const tablist = root.querySelector(".eh-parts");
    const notes = document.createElement("div");
    notes.className = "sx-notes";
    for (const tab of tablist.querySelectorAll(".eh-part")) {
        const note = tab.querySelector(".sv-mode-text");
        note.className = "sx-note";
        note.id = `try-note-${tab.dataset.part}`;
        note.dataset.note = tab.dataset.part;
        tab.setAttribute("aria-describedby", note.id);
        notes.append(note);
    }
    tablist.after(notes);

    const showNote = () => {
        const { part } = tablist.querySelector('[aria-selected="true"]').dataset;
        for (const note of notes.children) note.toggleAttribute("data-shown", note.dataset.note === part);
    };
    new MutationObserver(showNote).observe(tablist, { attributeFilter: ["aria-selected"], subtree: true });
    showNote();
}

// A card's link to a thing to try opens it in the hero's editor and brings the hero into
// view, so the visitor sees it work in the real window.
export function linkTries(root, scrollTarget) {
    const smooth = window.matchMedia("(prefers-reduced-motion: no-preference)");
    for (const link of document.querySelectorAll("[data-try]")) {
        link.addEventListener("click", (event) => {
            event.preventDefault();
            const tab = root.querySelector(`[role="tab"][data-part="${link.dataset.try}"]`);
            tab.click();
            scrollTarget.scrollIntoView({ behavior: smooth.matches ? "smooth" : "auto", block: "start" });
            tab.focus({ preventScroll: true });
        });
    }
}
