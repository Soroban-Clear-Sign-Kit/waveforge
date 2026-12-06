import path from "node:path";

export function isRustTestFile(relPath: string): boolean {
  const normalized = relPath.replace(/\\/g, "/");
  const base = path.basename(normalized);
  return (
    base === "test.rs" ||
    base === "tests.rs" ||
    normalized.startsWith("tests/") ||
    normalized.includes("/tests/")
  );
}

/**
 * Strips Rust line comments (`//`), nested block comments (`/* ... *\/`),
 * regular string literals (`"..."`), raw string literals (`r#"..."#`),
 * and char literals (`'a'`, `'{'`) while preserving line breaks (`\n`)
 * so line numbers remain exact.
 */
export function stripRustCommentsAndStrings(src: string): string {
  const out: string[] = [];
  const len = src.length;
  let i = 0;

  while (i < len) {
    const ch = src[i]!;
    const next = i + 1 < len ? src[i + 1] : "";

    // Line comment: // ...
    if (ch === "/" && next === "/") {
      out.push("  ");
      i += 2;
      while (i < len && src[i] !== "\n") {
        out.push(" ");
        i++;
      }
      continue;
    }

    // Nested block comment: /* ... */
    if (ch === "/" && next === "*") {
      let depth = 1;
      out.push("  ");
      i += 2;
      while (i < len && depth > 0) {
        if (src[i] === "/" && src[i + 1] === "*") {
          depth++;
          out.push("  ");
          i += 2;
        } else if (src[i] === "*" && src[i + 1] === "/") {
          depth--;
          out.push("  ");
          i += 2;
        } else if (src[i] === "\n") {
          out.push("\n");
          i++;
        } else {
          out.push(" ");
          i++;
        }
      }
      continue;
    }

    // Raw string literal: r"...", r#"..."#, br#"..."#
    if ((ch === "r" || (ch === "b" && next === "r")) && i < len) {
      let start = i;
      if (ch === "b") start++;
      let j = start + 1;
      let hashes = 0;
      while (j < len && src[j] === "#") {
        hashes++;
        j++;
      }
      if (j < len && src[j] === '"') {
        // Consume raw string
        for (let k = i; k <= j; k++) out.push(" ");
        i = j + 1;
        while (i < len) {
          if (src[i] === '"') {
            let closeHashes = 0;
            let m = i + 1;
            while (closeHashes < hashes && m < len && src[m] === "#") {
              closeHashes++;
              m++;
            }
            if (closeHashes === hashes) {
              for (let k = i; k < m; k++) out.push(" ");
              i = m;
              break;
            }
          }
          out.push(src[i] === "\n" ? "\n" : " ");
          i++;
        }
        continue;
      }
    }

    // Regular string literal: "..."
    if (ch === '"') {
      out.push(" ");
      i++;
      while (i < len) {
        if (src[i] === "\\") {
          out.push(" ");
          i++;
          if (i < len) {
            out.push(src[i] === "\n" ? "\n" : " ");
            i++;
          }
        } else if (src[i] === '"') {
          out.push(" ");
          i++;
          break;
        } else {
          out.push(src[i] === "\n" ? "\n" : " ");
          i++;
        }
      }
      continue;
    }

    // Char literal: 'x' or '\x' (avoid matching Rust lifetimes like `'a` or `'static`)
    if (ch === "'") {
      if (next === "\\" && i + 2 < len) {
        let end = i + 2;
        while (end < len && src[end] !== "'" && src[end] !== "\n" && end - i < 12) {
          end++;
        }
        if (end < len && src[end] === "'") {
          for (let k = i; k <= end; k++) out.push(" ");
          i = end + 1;
          continue;
        }
      } else if (i + 2 < len && src[i + 2] === "'" && next !== "\n") {
        out.push("   ");
        i += 3;
        continue;
      }
    }

    out.push(ch);
    i++;
  }

  return out.join("");
}
