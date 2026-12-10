// An error as Storybook's own process shows it: its `message` and `stack` only (its
// `IndexingError`, then `MultipleIndexingError`'s text), so the plugin's tree is made text, the
// layout the plugin's errors had before they were trees: the sentence, then each place on a line
// of its own under it (an error's first frame, `stacks`: from the root, `path:line:column`); a list
// (an AggregateError: a feature that can't be linked, can't be parsed) each member a line of its
// own, `  - <message>`, its places under it (a member's own list, each of its members' place), a
// reason someone else wrote (`cause`) after them, `Caused by: ` and its message. Main only.
import path from "node:path";
import { slash } from "../../utils/slash.ts";

/** A place's frame (`stacks`'), as the plugin writes a position. */
interface Frame {
  file: string;
  line: number;
  column: number;
}

/** `error`'s place as text (its first frame's, from `root`), if it has one. */
const placeOf = (error: Error, root: string) => {
  const [frame] = (Reflect.get(error, "stacks") as Frame[] | undefined) ?? [];
  return frame
    ? `${slash(path.relative(root, frame.file))}:${String(frame.line)}:${String(frame.column)}`
    : undefined;
};

/** `lines`, each indented by `indent` spaces. */
const indented = (lines: readonly string[], indent: number) =>
  lines.map((line) => `${" ".repeat(indent)}${line}`);

/** What follows an error's sentence, `indent` deep: its places, then its cause. */
const detailsOf = (error: Error, root: string, indent: number): string[] => {
  const places =
    error instanceof AggregateError
      ? (error.errors as unknown[]).flatMap((member) =>
          member instanceof Error ? [placeOf(member, root)] : [],
        )
      : [placeOf(error, root)];
  const { cause } = error;
  const reason =
    cause === undefined
      ? []
      : (cause instanceof Error
          ? `Caused by: ${cause.name}: ${cause.message}`
          : `Caused by: ${String(cause)}`
        ).split("\n");
  return indented(
    [...places.filter((place) => place !== undefined), ...reason],
    indent,
  );
};

/** A list's member as lines: `- <message>`, its details under it. */
const memberLines = (member: unknown, root: string) =>
  member instanceof Error
    ? [`  - ${member.message}`, ...detailsOf(member, root, 4)]
    : [`  - ${String(member)}`];

/**
 * `error` as Storybook's process shows it (`root`: the project's): the tree as text, no frames (its
 * places are in it); one with nothing to add (no place, no cause: a bug's, its frames its own) as
 * it is.
 */
export const indexingError = (error: Error, root: string) => {
  if (!(error instanceof AggregateError)) {
    const details = detailsOf(error, root, 2);
    return details.length === 0
      ? error
      : Object.assign(new Error([error.message, ...details].join("\n")), {
          stack: "",
        });
  }
  const lines = [
    error.message,
    ...(error.errors as unknown[]).flatMap((member) =>
      memberLines(member, root),
    ),
    ...detailsOf(Object.assign(new Error(), { cause: error.cause }), root, 2),
  ];
  return Object.assign(new Error(lines.join("\n")), { stack: "" });
};
