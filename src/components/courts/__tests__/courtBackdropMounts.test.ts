// Where the court backdrop is allowed to be.
//
// The owner asked for no court behind the working screens of the app. That is a
// fact about the whole source tree, so this test reads the tree: the backdrop
// may be mounted by the landing page and by the signed-out account shell only.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { resolve, relative, sep } from "node:path";
import { COURT } from "@/components/courts/CourtBackdrop";

/** src/components/courts/__tests__ -> src */
const SRC = resolve(__dirname, "..", "..", "..");

/** Every .tsx under src/, except the tests themselves. */
function componentFiles(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__" || entry.name === "node_modules") continue;
      componentFiles(full, found);
    } else if (entry.name.endsWith(".tsx") && !entry.name.includes(".test.")) {
      found.push(full);
    }
  }
  return found;
}

describe("the court backdrop stays on the signed-out pages", () => {
  it("is mounted by the landing page and the auth shell, and nothing else", () => {
    const mounts = componentFiles(SRC)
      .filter((file) => /<CourtBackdrop(?=[\s/>])/.test(readFileSync(file, "utf8")))
      .map((file) => relative(SRC, file).split(sep).join("/"))
      .sort();
    expect(mounts).toEqual(["layouts/AuthLayout.tsx", "pages/Index.tsx"]);
  });

  // So the ball can only ever be on the signed-out pages too.
  it("is the only thing that mounts the ball", () => {
    const mounts = componentFiles(SRC)
      .filter((file) => /<CourtBall(?=[\s/>])/.test(readFileSync(file, "utf8")))
      .map((file) => relative(SRC, file).split(sep).join("/"));
    expect(mounts).toEqual(["components/courts/CourtBackdrop.tsx"]);
  });

  it("is drawn to the ITF court plan, in centimetres", () => {
    expect(COURT.halfLength * 2).toBe(2377);
    expect(COURT.halfDoubles * 2).toBe(1097);
    expect(COURT.halfSingles * 2).toBe(823);
    expect(COURT.service).toBe(640);
  });
});
