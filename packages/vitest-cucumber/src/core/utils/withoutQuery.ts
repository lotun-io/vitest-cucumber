// A module id without its query (`?…`): the file it is. Main only.

export const withoutQuery = (id: string) => id.replace(/\?.*$/s, "");
