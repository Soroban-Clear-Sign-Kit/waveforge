import { promises as fs, type Dirent } from "node:fs";
import path from "node:path";

export async function fileExists(filePath: string): Promise<boolean> {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile();
  } catch {
    return false;
  }
}

export async function dirExists(dirPath: string): Promise<boolean> {
  try {
    const stat = await fs.stat(dirPath);
    return stat.isDirectory();
  } catch {
    return false;
  }
}

export async function readTextFile(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, "utf-8");
  } catch {
    return null;
  }
}

/**
 * Classifies a directory entry reliably across POSIX symlinks and Windows
 * OneDrive/cloud reparse points where Dirent.isFile() and Dirent.isDirectory()
 * can both return false.
 */
export async function classifyEntry(
  fullPath: string,
  entry: Dirent,
): Promise<"dir" | "file" | "other"> {
  if (entry.isDirectory()) return "dir";
  if (entry.isFile()) return "file";
  try {
    const stat = await fs.stat(fullPath);
    if (stat.isDirectory()) return "dir";
    if (stat.isFile()) return "file";
  } catch {
    // ignore broken symlinks or inaccessible entries
  }
  return "other";
}

export async function findFiles(
  dir: string,
  pattern: RegExp,
  ignoredDirs: ReadonlySet<string> = new Set(["node_modules", ".git", "dist"]),
): Promise<string[]> {
  const results: string[] = [];
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const kind = await classifyEntry(fullPath, entry);
      if (kind === "dir") {
        if (!ignoredDirs.has(entry.name)) {
          results.push(...(await findFiles(fullPath, pattern, ignoredDirs)));
        }
      } else if (kind === "file" && pattern.test(entry.name)) {
        results.push(fullPath);
      }
    }
  } catch {
    // ignore inaccessible directories
  }
  return results;
}

const RUST_IGNORED_DIRS = new Set(["target", "node_modules", ".git", "dist", "fixtures", "examples"]);

export async function findRustFiles(dir: string): Promise<string[]> {
  return findFiles(dir, /\.rs$/, RUST_IGNORED_DIRS);
}

const GO_IGNORED_DIRS = new Set(["vendor", "node_modules", ".git", "dist", "target", "fixtures", "examples"]);

export async function findGoModFiles(dir: string): Promise<string[]> {
  return findFiles(dir, /^go\.mod$/, GO_IGNORED_DIRS);
}

export async function hasGoMod(dir: string): Promise<boolean> {
  if (await fileExists(path.join(dir, "go.mod"))) {
    return true;
  }
  const matches = await findGoModFiles(dir);
  return matches.length > 0;
}
