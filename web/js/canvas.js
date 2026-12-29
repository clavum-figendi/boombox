/** A canvas that repaints only when what it shows has changed. */
export class Surface {
  #context; #rows; #ratio = 0; #width = 0; #height = 0; #key = null;
  /**
   * `redraw` runs whenever the canvas gets a new size, also when it first appears. `rows` lowers the vertical
   * resolution of pictures without fine detail in that direction; stretching them costs the page nothing.
   */
  constructor(canvas, redraw, rows = 1) {
    this.#context = canvas.getContext('2d'); this.#rows = rows;
    const fit = () => { if (this.#fit()) redraw(); };
    new ResizeObserver(fit).observe(canvas);
    // Moving the window to a screen of another density changes no size in CSS pixels.
    window.addEventListener('resize', fit);
  }
  #fit() {
    const context = this.#context, {canvas} = context, {width, height} = canvas.getBoundingClientRect(), ratio = Math.min(devicePixelRatio || 1, 2);
    if (width === this.#width && height === this.#height && ratio === this.#ratio) return false;
    this.#width = width; this.#height = height; this.#ratio = ratio; this.#key = null;
    // A hidden canvas shrinks to nothing and gives its memory back.
    canvas.width = Math.round(width * ratio); canvas.height = Math.ceil(height * ratio * this.#rows);
    context.setTransform(ratio, 0, 0, canvas.height / height || 1, 0, 0);
    return width > 0 && height > 0;
  }
  /** Clear and `paint(context, width, height)`, in CSS pixels, if a value in `key` differs from the last time. */
  draw(key, paint) {
    const width = this.#width, height = this.#height, last = this.#key;
    if (!width || !height || last?.length === key.length && key.every((value, i) => value === last[i])) return;
    this.#key = key;
    this.#context.clearRect(0, 0, width, height); paint(this.#context, width, height);
  }
}
