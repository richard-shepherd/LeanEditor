const ENDING = /\r\n|\r|\n/g

/** The text as the editor has it, with every line ending as `\n`. */
export const normalise = (text: string): string => text.replace(ENDING, '\n')

