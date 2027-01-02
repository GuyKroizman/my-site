/** Resolve diagonal corners on a palette grid at double density and light
 * the bevels from the upper left. Negative colours represent transparent air. */
export function paintRelief(
  width: number, height: number,
  colorAt: (x: number, y: number) => number,
  plot: (x: number, y: number, color: number) => void
): void {
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height ? -1 : colorAt(x, y);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const centre = at(x, y);
      for (const dy of [-1, 1]) {
        for (const dx of [-1, 1]) {
          const side = at(x + dx, y), end = at(x, y + dy);
          const corner = side === end && side !== at(x - dx, y) && end !== at(x, y - dy);
          const color = corner ? side : centre;
          if (color < 0) continue;
          const light = (side !== color ? -dx * 10 : 0) + (end !== color ? -dy * 18 : 0);
          const channel = (shift: number) => Math.max(0, Math.min(255, ((color >> shift) & 255) + light));
          plot(x * 2 + (dx > 0 ? 1 : 0), y * 2 + (dy > 0 ? 1 : 0),
            (channel(16) << 16) | (channel(8) << 8) | channel(0));
        }
      }
    }
  }
}

/** A fresh ImageData starts transparent. Write only the solid details. */
export function reliefImage(ctx: CanvasRenderingContext2D, width: number, pixels: number[], height = width): ImageData {
  const image = ctx.createImageData(width * 2, height * 2);
  paintRelief(width, height, (x, y) => pixels[y * width + x], (x, y, color) => {
    const i = (y * width * 2 + x) * 4;
    image.data[i] = color >> 16;
    image.data[i + 1] = (color >> 8) & 255;
    image.data[i + 2] = color & 255;
    image.data[i + 3] = 255;
  });
  return image;
}
