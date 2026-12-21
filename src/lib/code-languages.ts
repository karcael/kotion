import { foldForSearch } from "./text-fold"

export interface CodeLanguage {
  /** Name the highlighter knows (stored in the block's `language`). */
  value: string
  label: string
  /** Other names people search for. */
  aliases?: string[]
}

/**
 * Languages offered in the code block's picker. Every value is part of
 * lowlight's `common` set (checked by a test), so choosing one always
 * colours the code. An empty `language` means automatic detection.
 */
export const CODE_LANGUAGES: CodeLanguage[] = [
  { value: "plaintext", label: "Düz Metin", aliases: ["text", "txt"] },
  { value: "arduino", label: "Arduino", aliases: ["ino"] },
  { value: "bash", label: "Bash", aliases: ["sh", "zsh"] },
  { value: "c", label: "C", aliases: ["h"] },
  { value: "cpp", label: "C++", aliases: ["cc", "hpp"] },
  { value: "csharp", label: "C#", aliases: ["cs"] },
  { value: "css", label: "CSS" },
  { value: "diff", label: "Diff", aliases: ["patch"] },
  { value: "go", label: "Go", aliases: ["golang"] },
  { value: "graphql", label: "GraphQL", aliases: ["gql"] },
  { value: "html", label: "HTML", aliases: ["htm"] },
  { value: "ini", label: "INI", aliases: ["toml"] },
  { value: "java", label: "Java" },
  { value: "javascript", label: "JavaScript", aliases: ["js", "jsx"] },
  { value: "json", label: "JSON" },
  { value: "kotlin", label: "Kotlin", aliases: ["kt"] },
  { value: "less", label: "Less" },
  { value: "lua", label: "Lua" },
  { value: "makefile", label: "Makefile", aliases: ["make"] },
  { value: "markdown", label: "Markdown", aliases: ["md"] },
  { value: "objectivec", label: "Objective-C", aliases: ["objc"] },
  { value: "perl", label: "Perl", aliases: ["pl"] },
  { value: "php", label: "PHP" },
  { value: "python", label: "Python", aliases: ["py"] },
  { value: "r", label: "R" },
  { value: "ruby", label: "Ruby", aliases: ["rb"] },
  { value: "rust", label: "Rust", aliases: ["rs"] },
  { value: "scss", label: "SCSS", aliases: ["sass"] },
  { value: "shell", label: "Shell Oturumu", aliases: ["console", "terminal"] },
  { value: "sql", label: "SQL" },
  { value: "swift", label: "Swift" },
  { value: "typescript", label: "TypeScript", aliases: ["ts", "tsx"] },
  { value: "vbnet", label: "Visual Basic .NET", aliases: ["vb"] },
  { value: "wasm", label: "WebAssembly" },
  { value: "xml", label: "XML", aliases: ["svg", "rss"] },
  { value: "yaml", label: "YAML", aliases: ["yml"] },
]

export const AUTO_LANGUAGE_LABEL = "Otomatik"

/** Label for a stored `language` value. */
export function codeLanguageLabel(value: string | null | undefined): string {
  if (!value) return AUTO_LANGUAGE_LABEL
  return CODE_LANGUAGES.find((l) => l.value === value)?.label ?? value
}

/**
 * Languages matching the query: names that start with it first, then other
 * names (value, short names) that start with it, then any that contain it.
 */
export function filterCodeLanguages(query: string): CodeLanguage[] {
  const q = foldForSearch(query.trim())
  if (!q) return CODE_LANGUAGES

  const tiers: CodeLanguage[][] = [[], [], []]
  for (const language of CODE_LANGUAGES) {
    const label = foldForSearch(language.label)
    const others = [language.value, ...(language.aliases ?? [])].map(foldForSearch)
    if (label.startsWith(q)) tiers[0].push(language)
    else if (others.some((name) => name.startsWith(q))) tiers[1].push(language)
    else if ([label, ...others].some((name) => name.includes(q))) tiers[2].push(language)
  }
  return tiers.flat()
}
