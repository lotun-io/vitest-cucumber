// A path with `/` for its separators (Windows' `\` replaced). Anywhere.

export const slash = (path: string) => path.replaceAll("\\", "/");
