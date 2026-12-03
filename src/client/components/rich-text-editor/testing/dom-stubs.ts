/**
 * What ProseMirror asks of a browser that jsdom leaves out: the geometry it measures when it
 * scrolls the cursor into view. The component tests check the document, never the layout.
 */
export function installLayoutStubs(): void {
  const rect = { x: 0, y: 0, width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 };
  const stub = {
    getBoundingClientRect: () => ({ ...rect, toJSON: () => rect }),
    getClientRects: () => [],
  };
  for (const target of [Range.prototype, Element.prototype]) {
    Object.assign(target, stub);
  }
  Object.assign(Document.prototype, { elementFromPoint: () => null });
}
