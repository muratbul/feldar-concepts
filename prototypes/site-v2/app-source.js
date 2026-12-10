// The page's pieces of the app come from prototypes/editor-hero, so the editor window and
// every piece keep one source of markup. The source page is fetched once; each part taken
// from it is a copy with its relative links resolved from the source's folder.
const SOURCE = new URL("../editor-hero/index.html", import.meta.url);
const LINK_ATTRIBUTES = ["src", "href"];

let source;

export function loadAppSource() {
    source ??= fetch(SOURCE).then(async (response) => {
        if (!response.ok) {
            throw new Error(`Could not load the app's pieces from ${SOURCE}: ${response.status}`);
        }
        return new DOMParser().parseFromString(await response.text(), "text/html");
    });
    return source;
}

function rebaseLinks(root) {
    for (const element of root.querySelectorAll("[src], [href]")) {
        for (const name of LINK_ATTRIBUTES) {
            const link = element.getAttribute(name);
            if (link && !link.startsWith("#")) {
                element.setAttribute(name, new URL(link, SOURCE).href);
            }
        }
    }
}

// A copy can carry ids the editor on the same page also has, such as the record chart's
// gradient. Each copy's ids take a suffix, and every reference inside it follows: lists of
// ids (aria-controls, for), fragment links and url(#...) paint.
const ID_LIST_ATTRIBUTES = ["aria-controls", "aria-labelledby", "aria-describedby", "aria-owns", "for"];
const FRAGMENT_REFERENCE = /url\(#([^)]+)\)|^#(.+)$/g;

let copies = 0;

function renameIds(root, suffix) {
    const renamed = new Map();
    for (const element of root.querySelectorAll("[id]")) {
        renamed.set(element.id, `${element.id}-${suffix}`);
        element.id = renamed.get(element.id);
    }
    if (renamed.size === 0) return;

    const rename = (id) => renamed.get(id) ?? id;
    for (const element of root.querySelectorAll("*")) {
        for (const attribute of element.attributes) {
            const value = ID_LIST_ATTRIBUTES.includes(attribute.name)
                ? attribute.value.split(/\s+/).map(rename).join(" ")
                : attribute.value.replace(FRAGMENT_REFERENCE, (match, inUrl, inLink) =>
                      inUrl ? `url(#${rename(inUrl)})` : `#${rename(inLink)}`,
                  );
            if (value !== attribute.value) attribute.value = value;
        }
    }
}

export function takePart(page, selector) {
    const part = page.querySelector(selector);
    if (!part) {
        throw new Error(`The editor prototype has no ${selector}`);
    }
    const copy = part.cloneNode(true);
    rebaseLinks(copy);
    copies += 1;
    renameIds(copy, `copy${copies}`);
    return copy;
}
