/** What the page and the server send each other about the opened file. */

/** The file's text at some point. Later versions have higher numbers, even if the server is restarted. */
export interface FileVersion {
  version: number
  text: string
}

/** The file's current text, or why it can't be read. */
export type FileUpdate = ({ name: string } & FileVersion) | { name: string; error: string }

/** The new text, and the version it was made from. */
export type SaveRequest = FileVersion

/** Nothing is written if the file has changed since the version that the new text was made from. */
export type SaveResult = { saved: number } | { conflict: FileVersion } | { error: string }
