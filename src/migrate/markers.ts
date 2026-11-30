export const OURS_MARKER = "<<<<<<< this project";
export const SPLIT_MARKER = "=======";
export const theirsMarker = (version: string): string =>
  `>>>>>>> kickoff ${version}`;

type Hunk = { equal: string[] } | { ours: string[]; theirs: string[] };

// Longest common subsequence of lines, after trimming the shared start and end
// so the table only covers the part that differs.
const diffLines = (ours: string[], theirs: string[]): Hunk[] => {
  let start = 0;
  while (
    start < ours.length &&
    start < theirs.length &&
    ours[start] === theirs[start]
  ) {
    start += 1;
  }

  let end = 0;
  while (
    end < ours.length - start &&
    end < theirs.length - start &&
    ours[ours.length - 1 - end] === theirs[theirs.length - 1 - end]
  ) {
    end += 1;
  }

  const a = ours.slice(start, ours.length - end);
  const b = theirs.slice(start, theirs.length - end);
  const width = b.length + 1;
  const table = new Uint32Array((a.length + 1) * width);

  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i * width + j] =
        a[i] === b[j]
          ? (table[(i + 1) * width + j + 1] ?? 0) + 1
          : Math.max(
              table[(i + 1) * width + j] ?? 0,
              table[i * width + j + 1] ?? 0,
            );
    }
  }

  const hunks: Hunk[] = [{ equal: ours.slice(0, start) }];
  let changed = { ours: [] as string[], theirs: [] as string[] };
  const flush = () => {
    if (changed.ours.length > 0 || changed.theirs.length > 0) {
      hunks.push(changed);
      changed = { ours: [], theirs: [] };
    }
  };
  let i = 0;
  let j = 0;

  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      flush();
      hunks.push({ equal: [a[i] ?? ""] });
      i += 1;
      j += 1;
    } else if (
      j >= b.length ||
      (i < a.length &&
        (table[(i + 1) * width + j] ?? 0) >= (table[i * width + j + 1] ?? 0))
    ) {
      changed.ours.push(a[i] ?? "");
      i += 1;
    } else {
      changed.theirs.push(b[j] ?? "");
      j += 1;
    }
  }
  flush();
  hunks.push({ equal: ours.slice(ours.length - end) });

  return hunks;
};

/**
 * The project's copy with git-style conflict markers around each place it
 * differs from kickoff's: the project's lines first, then kickoff's.
 */
export const withConflictMarkers = (
  ours: string,
  theirs: string,
  version: string,
): string =>
  diffLines(ours.split("\n"), theirs.split("\n"))
    .flatMap((hunk) =>
      "equal" in hunk
        ? hunk.equal
        : [
            OURS_MARKER,
            ...hunk.ours,
            SPLIT_MARKER,
            ...hunk.theirs,
            theirsMarker(version),
          ],
    )
    .join("\n");
