// A path with `/` on every platform (Windows' `\\` made `/`), as Vite and Vitest write paths.
// Browser-safe.

/** `file` with `/`. */
export const slash = (file: string) => file.replaceAll("\\", "/");
