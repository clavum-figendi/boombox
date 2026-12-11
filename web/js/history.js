/** Bounded undo/redo over serialized states. Rapid edits (a slider drag) coalesce into one step. */
export class History {
  #undo = []; #redo = []; #current = null; #stamp = -Infinity;
  constructor({limit = 100, coalesceMs = 500} = {}) { this.limit = limit; this.coalesceMs = coalesceMs; }
  get canUndo() { return this.#undo.length > 0; }
  get canRedo() { return this.#redo.length > 0; }
  /** Forget everything and start from `state` (after loading a project or track). */
  reset(state) { this.#undo = []; this.#redo = []; this.#current = state; this.#stamp = -Infinity; }
  /** Note a new state. With `coalesce`, a change within `coalesceMs` of the last one extends that step. */
  record(state, now = Date.now(), coalesce = true) {
    if (state === this.#current) return false;
    if (this.#current !== null && !(coalesce && now - this.#stamp < this.coalesceMs)) {
      this.#undo.push(this.#current);
      if (this.#undo.length > this.limit) this.#undo.shift();
    }
    this.#redo = []; this.#current = state; this.#stamp = coalesce ? now : -Infinity;
    return true;
  }
  #step(from, to) {
    if (!from.length) return null;
    to.push(this.#current); this.#current = from.pop(); this.#stamp = -Infinity;
    return this.#current;
  }
  /** The state to restore, or null when there is nothing to undo. */
  undo() { return this.#step(this.#undo, this.#redo); }
  redo() { return this.#step(this.#redo, this.#undo); }
}
