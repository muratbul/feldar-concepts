// A part of the app marked data-fit keeps its own layout and is zoomed down, as a screenshot
// would be, where the box it stands in is narrower than the part's own width. That width is
// the part's --sv-fit (a number of pixels) in cards.css, so a layout can change it. A part
// with a --sv-fit-most above 1 is also enlarged, up to that, where its box is wider.
function fit(part, available) {
    const style = getComputedStyle(part);
    const width = Number(style.getPropertyValue("--sv-fit"));
    const most = Number(style.getPropertyValue("--sv-fit-most")) || 1;
    part.style.zoom = String(Math.min(most, available / width));
}

export function fitParts(root) {
    const parts = [...root.querySelectorAll("[data-fit]")];
    const observer = new ResizeObserver((entries) => {
        for (const { target, contentRect } of entries) {
            for (const part of parts) {
                if (part.parentElement === target) fit(part, contentRect.width);
            }
        }
    });
    for (const box of new Set(parts.map((part) => part.parentElement))) observer.observe(box);
}
