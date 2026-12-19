// Shows one part of a page (marked data-show="name") and hides the others.
export function showOnly(page: HTMLElement, name: string) {
  page.querySelectorAll<HTMLElement>('[data-show]').forEach((part) => { part.hidden = part.dataset.show !== name; });
}
