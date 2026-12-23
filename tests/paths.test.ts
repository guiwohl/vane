import { describe, expect, test } from "claude-code/testing";
import { directoryOf } from "../hooks/agents-place";
import {
  fileUrl,
  folderName,
  homeFolder,
  isInside,
  nativePath,
  relativePath,
  tildePath,
} from "../hooks/paths";
import { disabledServersOf, projectRootOf } from "../hooks/servers";

const HOME = "C:\\Users\\Me";
const WORK = "C:\\Users\\Me\\work";

describe("Windows paths", () => {
  test("PW1 a file under the working folder is shown relative to it", () => {
    expect(relativePath(`${WORK}\\src\\a.ts`, WORK)).toBe("src\\a.ts");
    expect(relativePath("c:/users/me/work/src/a.ts", WORK)).toBe("src/a.ts");
    expect(relativePath("C:\\Users\\Me\\workshop\\a.ts", WORK)).toBe(
      "C:\\Users\\Me\\workshop\\a.ts",
    );
  });

  test("PW2 the home folder is shown as a tilde", () => {
    expect(tildePath(WORK, HOME)).toBe("~\\work");
    expect(tildePath(HOME, `${HOME}\\`)).toBe("~");
  });

  test("PW3 the root git prints with slashes holds the working folder", () => {
    expect(isInside(WORK, "C:/Users/Me/work")).toBe(true);
    expect(isInside(WORK, "C:/Users/Me/other")).toBe(false);
    expect(folderName("C:/Users/Me/work")).toBe("work");
    expect(folderName(WORK)).toBe("work");
  });

  test("PW4 the folder of a call is found from a file path and from a leading cd", () => {
    expect(directoryOf({ file_path: `${WORK}\\a.ts` })).toBe(WORK);
    expect(directoryOf({ file_path: "C:\\a.ts" })).toBe("C:/");
    expect(directoryOf({ command: "cd C:/Users/Me/work && ls" })).toBe("C:/Users/Me/work");
    expect(directoryOf({ command: 'cd "C:\\My Files\\app" && ls' })).toBe("C:\\My Files\\app");
  });

  test("PW5 a Git Bash drive becomes a Windows drive only on Windows", () => {
    expect(nativePath("/c/Users/Me", WORK)).toBe("C:/Users/Me");
    expect(nativePath("/c/Users/Me", "/work")).toBe("/c/Users/Me");
  });

  test("PW6 a file link has the form Windows opens", () => {
    expect(fileUrl("C:\\My Files\\a.ts")).toBe("file:///C:/My%20Files/a.ts");
    expect(fileUrl("\\\\host\\share\\a.ts")).toBe("file://host/share/a.ts");
  });

  test("PW7 project settings are found when the config writes the folder with slashes", () => {
    const config = JSON.stringify({
      projects: { "C:/Users/Me/work": { disabledMcpServers: ["db"] } },
    });

    expect(disabledServersOf(config, `${WORK}\\src`)).toEqual(["db"]);
    expect(projectRootOf(config, `${WORK}\\src`)).toBe("C:/Users/Me/work");
  });
});

describe("the home folder", () => {
  test("PH1 the Windows profile wins over HOME, and only when it is a Windows path", () => {
    expect(homeFolder("H:\\", HOME)).toBe(HOME);
    expect(homeFolder(undefined, HOME)).toBe(HOME);
    expect(homeFolder("/home/me", undefined)).toBe("/home/me");
    expect(homeFolder("/home/me", "/mnt/c/Users/Me")).toBe("/home/me");
  });
});

describe("POSIX paths", () => {
  test("PP1 a path keeps its case and its backslashes", () => {
    expect(relativePath("/Work/a.ts", "/work")).toBe("/Work/a.ts");
    expect(relativePath("/work/a\\b.ts", "/work")).toBe("a\\b.ts");
    expect(folderName("/work/a\\b")).toBe("a\\b");
    expect(tildePath("/home/me/x", "/home/me/")).toBe("~/x");
    expect(directoryOf({ file_path: "/work/src/a.ts" })).toBe("/work/src");
    expect(fileUrl("/work/a b.ts")).toBe("file:///work/a%20b.ts");
  });
});
