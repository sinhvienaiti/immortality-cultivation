/** Small element builder: text is always set as text. */
type Child = Node | string | null;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== "") node.className = className;
  for (const child of children) if (child !== null) node.append(child);
  return node;
}
export function button(className: string, label: string, onClick: () => void): HTMLButtonElement {
  const node = el("button", className, label);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}
export const setText = (node: Node, text: string): void => { if (node.textContent !== text) node.textContent = text; };
