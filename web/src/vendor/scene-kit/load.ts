// Imported by the 2D bundle: keep three.js out of this file.

/** Load a same-origin script once (the 3D bundle), so the 2D demo never pays for three.js. */
export function loadScript(src: string): Promise<void> {
  const found = document.querySelector<HTMLScriptElement>(`script[data-src="${src}"]`);

  if (found) return found.dataset.loaded ? Promise.resolve() : new Promise((r, j) => { found.addEventListener("load", () => r()); found.addEventListener("error", j); });

  return new Promise((resolve, reject) => {
    const s = Object.assign(document.createElement("script"), { src });
    s.dataset.src = src;
    s.onload = () => { s.dataset.loaded = "1"; resolve(); };
    s.onerror = () => reject(new Error(`could not load ${src}`));
    document.head.append(s);
  });
}
