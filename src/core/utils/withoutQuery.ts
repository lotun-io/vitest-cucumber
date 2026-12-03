// A module id without its query (`?…`): the file it is.

export const withoutQuery = (id: string) => id.replace(/\?.*$/s, "");
