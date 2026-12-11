// Mounts the sample editor and returns its controls: the stage's parts (things to try, the
// window, its foot) come from prototypes/editor-hero, and that prototype's script runs them.
import { fillLibrary, initEditorHero } from "../editor-hero/editor-hero.js";
import { loadAppSource, takePart } from "./app-source.js";

export async function mountEditor(holder) {
    const source = await loadAppSource();
    const desk = takePart(source, "[data-editor-hero]");
    fillLibrary(desk, takePart(source, ".app-piece--library"));
    holder.dataset.part = desk.dataset.part;
    holder.append(...desk.querySelector(".eh-stage").children);
    return initEditorHero(holder);
}
