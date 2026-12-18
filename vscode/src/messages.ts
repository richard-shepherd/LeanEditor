/** What our extension and its editor page send each other. */

/** From the page. */
export type FromPage =
  /** The page is ready for the file. */
  | { type: 'ready' }
  /** The page is showing this text (sent after each change, so tests can check it). */
  | { type: 'shown'; text: string }
  /** Something went wrong in the page. */
  | { type: 'error'; message: string }

/** From the extension. */
export type ToPage =
  /** The file's name and current text. Sent at the start, and after every change made elsewhere. */
  { type: 'text'; name: string; text: string }
