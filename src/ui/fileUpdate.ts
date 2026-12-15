/** What the server sends about the opened file: its current text, or why it can't be read. */
export type FileUpdate = { name: string; text: string } | { name: string; error: string }
