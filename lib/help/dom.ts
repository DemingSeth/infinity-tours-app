// Help panel: reading the page (browser only). Kept apart from the component so
// the rules are easy to find and the Help UI itself is never part of what it
// reads: anything inside [data-help-ui] is skipped.

import { clip } from "./shared";

export interface PageSection {
  label: string;
  el: Element;
}

const SECTION_SELECTOR = "h1, h2, h3, [data-help-section]";

function isHelpUi(node: Node | null): boolean {
  const el = node instanceof Element ? node : node?.parentElement ?? null;
  return !!el?.closest("[data-help-ui]");
}

function visible(el: Element): boolean {
  return el.getClientRects().length > 0;
}

function main(): Element {
  return document.querySelector("main") ?? document.body;
}

// The "Which part" list: headings h1 to h3 inside the main content, plus any
// element the app marks with data-help-section (tour tabs, itinerary days,
// Overview cards), in page order. Labels are unique.
export function scanSections(): PageSection[] {
  const seen = new Set<string>();
  const out: PageSection[] = [];
  main().querySelectorAll(SECTION_SELECTOR).forEach(el => {
    if (isHelpUi(el) || !visible(el)) return;
    const label = clip(el.getAttribute("data-help-section") || (el as HTMLElement).innerText || el.textContent, 120);
    if (!label || seen.has(label)) return;
    seen.add(label);
    out.push({ label, el });
  });
  return out;
}

// The page's own title: the element marked data-help-title (the tour name),
// else the first h1 or h2 in the main content, else the document title.
export function pageTitle(): string {
  const m = main();
  const el = m.querySelector("[data-help-title]") ?? m.querySelector("h1") ?? m.querySelector("h2");
  return clip((el as HTMLElement | null)?.innerText || el?.textContent || document.title, 300);
}

// The nearest section at or above a node: walk the sections in page order and
// keep the last one that contains the node or comes before it.
export function sectionAbove(node: Node, sections: PageSection[]): string | undefined {
  let best: string | undefined;
  for (const s of sections) {
    if (s.el === node || s.el.contains(node)) {
      best = s.label;
      continue;
    }
    if (s.el.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) best = s.label;
    else break;
  }
  return best;
}

// What a pointed-at element says, for "Pointing at": its visible text, else
// its accessible label. Form field values are never read (they can hold
// student details).
export function describeElement(el: Element): string {
  const text = clip((el as HTMLElement).innerText || "", 300);
  if (text) return text;
  for (const attr of ["aria-label", "title", "alt", "placeholder", "name"]) {
    const v = el.getAttribute(attr);
    if (v && v.trim()) return clip(v, 300);
  }
  const tag = el.tagName.toLowerCase();
  if (tag === "img") return "An image";
  if (tag === "input" || tag === "textarea" || tag === "select") return "A form field";
  return `An empty area (${tag})`;
}

// Text the person highlighted before pressing Help, with the section it sits
// in. Ignores selections inside the Help UI.
export function readSelection(): { text: string; node: Node } | null {
  const sel = typeof window !== "undefined" ? window.getSelection() : null;
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
  const text = clip(sel.toString(), 1000);
  if (!text) return null;
  const node = sel.getRangeAt(0).startContainer;
  if (isHelpUi(node)) return null;
  return { text, node };
}

export function isInsideHelpUi(target: EventTarget | null): boolean {
  return target instanceof Node ? isHelpUi(target) : false;
}
