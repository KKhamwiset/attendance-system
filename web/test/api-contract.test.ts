// Things the web app copies from the API by hand. The API is the one that enforces them, so when one side changes and
// the other does not, the app shows menus the API refuses (or hides ones it allows), or every face scan is rejected.
// These tests read the API's own files, so CI fails on the pull request that forgot to change both sides.
import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as api from "../../api/src/shared/departments";
import {
  DEPARTMENT_ACCESS,
  DEPARTMENT_LABELS,
  DEPARTMENTS,
} from "../src/lib/utils/departments";
import { FACE_MODEL } from "../src/lib/utils/face";

const root = join(import.meta.dir, "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("ฝ่าย (departments)", () => {
  test("the menu uses the same ฝ่าย-to-feature rules the API enforces", () => {
    expect(DEPARTMENT_ACCESS).toEqual(api.DEPARTMENT_ACCESS);
  });

  test("the same 4 ฝ่าย with the same names as the database and the API", () => {
    const enumBody =
      read("api/prisma/schema.prisma").match(
        /enum Department \{([^}]*)\}/,
      )?.[1] ?? "";
    const schemaDepartments = enumBody.split(/\s+/).filter(Boolean);
    expect([...DEPARTMENTS].sort()).toEqual([...schemaDepartments].sort());
    expect(DEPARTMENT_LABELS).toEqual(api.DEPARTMENT_LABELS);
  });
});

describe("face models", () => {
  test("the browser sends the model name the API accepts", () => {
    const apiModel = read("api/src/modules/face/model.ts").match(
      /CURRENT_FACE_MODEL = '([^']+)'/,
    )?.[1];
    expect(apiModel).toBe(FACE_MODEL);
  });

  test("the committed model files are byte-for-byte the ones listed (with their licenses) in face-models/README.md", () => {
    const readme = read("web/static/face-models/README.md");
    const rows = [
      ...readme.matchAll(/\| `([^`]+\.onnx)` \|.*\| `([0-9a-f]{64})` \|/g),
    ];
    expect(rows.length).toBe(2);
    for (const [, file, sha256] of rows) {
      const bytes = readFileSync(join(root, "web/static/face-models", file!));
      expect({
        file,
        sha256: createHash("sha256").update(bytes).digest("hex"),
      }).toEqual({ file, sha256 });
    }
  });
});
