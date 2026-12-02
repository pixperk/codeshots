/**
 * Editor styles.
 *
 * The first version of this changed the shape of a tab and the wording of the
 * status bar, and the honest verdict on it was that every editor looked the
 * same. It was right: what distinguishes editors is not tab corners, it is
 * which chrome exists at all. Xcode has no tab bar, it has a jump bar. Neovim
 * has neither, it has a statusline with a mode in it, relative line numbers
 * and tildes past the end of the buffer. Sublime always shows a minimap.
 *
 * So a style here decides structure, not decoration. No logos are drawn and no
 * theme is bundled: the shape of the chrome is filled with whatever colours
 * the chosen theme supplies.
 */
export type EditorStyleId = "vscode" | "jetbrains" | "xcode" | "zed" | "sublime" | "neovim";

/** What occupies the strip above the code. */
export type HeaderKind = "tabs" | "jumpbar" | "none";

/** How the bottom strip is laid out. */
export type StatusKind = "plain" | "powerline" | "minimal" | "none";

export type EditorStyle = {
  id: EditorStyleId;
  label: string;
  note: string;

  header: HeaderKind;
  /** Where the active tab's accent bar sits. */
  accent: "top" | "bottom" | "none" | "fill";
  tabIcons: boolean;
  /** Corner radius of a tab, as a fraction of the header height. */
  tabRadius: number;
  /** Tabs lean, as Sublime's do. 0 is square. */
  tabSlant: number;
  tabDividers: boolean;
  tabClose: boolean;
  /** Header height, as a multiple of font size. */
  headerScale: number;

  /** Line numbers counted from the cursor, as Vim does. */
  relativeNumbers: boolean;
  /** Draws a band across the line the cursor is on, and a block cursor on it. */
  cursorLine: boolean;
  /** Drawn on every row past the end of the buffer. Vim's tildes. */
  filler: string | null;
  /** This editor always shows a minimap, whatever the snippet asks for. */
  forcesMinimap: boolean;
  /** This editor has no file explorer of the kind the sidebar draws. */
  suppressesSidebar: boolean;

  status: StatusKind;
  /** A command line under the status bar, as Vim has. */
  commandLine: boolean;
  /** A row under the header naming the file's path, as Zed and Xcode show. */
  pathRow: boolean;
  /** Diagnostics counts sit at the left of the status bar. */
  statusDiagnosticsLeft: boolean;
  /** How the path row joins its parts. */
  crumbSeparator: "chevron" | "slash";
  /** What this editor calls its file tree. */
  explorerTitle: string;

  // --- The left region. This is where editors differ most, and drawing VS
  // Code's icon strip beside every one of them is what made them all look the
  // same in the first place.
  /**
   * `strip`   a vertical icon rail outside the panel, as VS Code and JetBrains have
   * `none`    no rail at all, as Zed, Sublime and Neovim
   */
  rail: "strip" | "none";
  /**
   * `caps`     a small all-caps label, as VS Code writes EXPLORER
   * `dropdown` a name with a disclosure arrow and action icons, as JetBrains
   * `iconrow`  a row of navigator icons across the top, as Xcode
   * `path`     the project path in italic, as Neo-tree
   * `plain`    the project name, nothing else
   */
  panelHeader: "caps" | "dropdown" | "iconrow" | "path" | "plain";
  /** File-type icons in the tree. Sublime shows none by default. */
  treeIcons: boolean;
  /**
   * `caps`     the folder name in capitals, as Sublime
   * `namepath` the name followed by its path in grey, as JetBrains
   * `plain`    just the name
   */
  treeRoot: "caps" | "namepath" | "plain";
  /** A filter box pinned to the bottom of the panel, as Xcode has. */
  panelFilter: boolean;
  /**
   * The navigation bar: the row naming the path to the open file.
   *
   * JetBrains' own documentation is explicit that it "is located in the status
   * bar at the bottom of the main window", and that putting it at the top is
   * an option rather than the default. It was drawn at the top here, which
   * also meant it duplicated the breadcrumb under the tab strip — the same
   * path printed twice in one window.
   */
  navBar: "top" | "bottom" | "none";
  /** This editor's own path row makes the breadcrumb under the tabs a repeat. */
  suppressesBreadcrumb: boolean;
  /**
   * Where the current branch is shown.
   *
   * JetBrains moved it into the header: its VCS widget "has replaced the
   * branch widget previously located in the status bar at the bottom".
   */
  branchIn: "status" | "header" | "none";
  /**
   * What the window title says.
   * `file`    "retry.ts — api", as most editors
   * `project` "api / main", as Zed writes the project and its branch
   * `scheme`  a run/stop pair and a scheme chip, as Xcode's toolbar
   * `toolbar` project, branch and run widgets, as JetBrains' window header
   */
  titleBar: "file" | "project" | "scheme" | "toolbar";
  /** Back and forward arrows at the head of the jump bar, as Xcode has. */
  jumpArrows: boolean;
  /** New-tab and split controls at the right of the tab strip, as Zed has. */
  tabActions: boolean;
  statusRight: (ctx: StatusContext) => string[];
};

export type StatusContext = {
  lines: number;
  tabSize: number;
  /**
   * How the code in the window is actually indented.
   *
   * Separate from `tabSize` because they answer different questions: the width
   * one level is drawn at, and whether a level is a tab character or that many
   * spaces. A Go file is indented with tabs shown two wide, and a status bar
   * that reads "Spaces: 2" over it is stating the one thing `gofmt` guarantees
   * is false.
   */
  indent: "tab" | "space";
  /** The file line the cursor sits on — the same one the gutter counts from. */
  cursorLine: number;
  /** The column it sits in — the cell the block cursor is drawn on. */
  cursorColumn: number;
  language: string;
  file: string;
  branch: string;
};

/** The status bar's own words for how the file is indented. */
export function indentLabel(c: StatusContext): string {
  return c.indent === "tab" ? `Tab Size: ${c.tabSize}` : `Spaces: ${c.tabSize}`;
}

const BASE = {
  header: "tabs" as HeaderKind,
  accent: "top" as const,
  tabIcons: true,
  tabRadius: 0,
  tabSlant: 0,
  tabDividers: true,
  tabClose: true,
  headerScale: 2.5,
  relativeNumbers: false,
  cursorLine: false,
  filler: null,
  forcesMinimap: false,
  suppressesSidebar: false,
  status: "plain" as StatusKind,
  commandLine: false,
  pathRow: false,
  statusDiagnosticsLeft: true,
  crumbSeparator: "chevron" as const,
  explorerTitle: "EXPLORER",
  rail: "strip" as const,
  panelHeader: "caps" as const,
  treeIcons: true,
  treeRoot: "plain" as const,
  panelFilter: false,
  navBar: "none" as const,
  suppressesBreadcrumb: false,
  branchIn: "status" as const,
  titleBar: "file" as const,
  jumpArrows: false,
  tabActions: false,
};

export const EDITOR_STYLES: EditorStyle[] = [
  {
    ...BASE,
    id: "vscode",
    label: "VS Code",
    note: "Tabs with file icons, an accent above the active one, a talkative status bar.",
    statusRight: (c) => [
      `Ln ${c.cursorLine}, Col ${c.cursorColumn}`,
      indentLabel(c),
      "UTF-8",
      "LF",
      c.language,
    ],
  },
  {
    ...BASE,
    id: "jetbrains",
    label: "JetBrains",
    note: "A header with project, branch and run widgets, and the path along the bottom.",
    accent: "bottom",
    tabRadius: 0.22,
    tabDividers: false,
    explorerTitle: "Project",
    panelHeader: "dropdown",
    treeRoot: "namepath",
    // The path runs along the bottom, which is where its own docs put it, so
    // the breadcrumb under the tabs would be the same path printed twice.
    navBar: "bottom",
    suppressesBreadcrumb: true,
    branchIn: "header",
    titleBar: "toolbar",
    // Position, line endings, encoding, indent. No language name: that is a
    // VS Code widget, and it was the last thing making the two status bars
    // read as the same row of text.
    statusRight: (c) => [`${c.cursorLine}:${c.cursorColumn}`, "LF", "UTF-8", c.indent === "tab" ? `${c.tabSize}-wide tabs` : `${c.tabSize} spaces`],
  },
  {
    ...BASE,
    id: "xcode",
    label: "Xcode",
    note: "No tab bar at all. A jump bar names the file, and the chrome stays out of the way.",
    header: "jumpbar",
    headerScale: 2.3,
    explorerTitle: "Navigator",
    rail: "none",
    panelHeader: "iconrow",
    panelFilter: true,
    titleBar: "scheme",
    jumpArrows: true,
    tabClose: false,
    status: "minimal",
    statusDiagnosticsLeft: false,
    statusRight: (c) => [`Line ${c.lines}`, c.language],
  },
  {
    ...BASE,
    id: "zed",
    label: "Zed",
    // Checked against zed.dev: no activity bar at all, plain text tabs, a
    // path row under them, and diagnostics at the left of the status bar.
    note: "No activity bar. Plain text tabs, a file path under them, a quiet status bar.",
    accent: "bottom",
    tabIcons: false,
    headerScale: 2.2,
    suppressesSidebar: false,
    pathRow: true,
    crumbSeparator: "slash",
    explorerTitle: "Project",
    rail: "none",
    panelHeader: "plain",
    titleBar: "project",
    tabActions: true,
    status: "minimal",
    statusRight: (c) => [c.language],
  },
  {
    ...BASE,
    id: "sublime",
    label: "Sublime Text",
    note: "Leaning tabs with no accent, and the minimap it has always kept on the right.",
    accent: "none",
    tabIcons: false,
    tabSlant: 0.42,
    tabDividers: false,
    explorerTitle: "FOLDERS",
    rail: "none",
    panelHeader: "caps",
    treeIcons: false,
    treeRoot: "caps",
    headerScale: 2.3,
    forcesMinimap: true,
    statusRight: (c) => [`Line ${c.cursorLine}, Column ${c.cursorColumn}`, indentLabel(c), c.language],
  },
  {
    ...BASE,
    id: "neovim",
    label: "Neovim",
    // A real Neovim window almost always shows both: a band across the line
    // the cursor is on, and the block cursor itself.
    cursorLine: true,
    note: "A powerline statusline with the mode in it, relative numbers, tildes past the buffer.",
    header: "none",
    headerScale: 0,
    tabIcons: false,
    tabClose: false,
    tabDividers: false,
    // Checked against a LazyVim session: a powerline statusline whose first
    // block is the mode, relative numbers with the absolute one on the cursor
    // line, and tildes past the end of the buffer.
    explorerTitle: "Neo-tree",
    rail: "none",
    panelHeader: "path",
    relativeNumbers: true,
    filler: "~",
    suppressesSidebar: false,
    status: "powerline",
    commandLine: true,
    statusDiagnosticsLeft: false,
    statusRight: (c) => [c.language, "utf-8[unix]", `${c.cursorLine}:${c.cursorColumn}`, "100%"],
  },
];

export const EDITOR_BY_ID = new Map(EDITOR_STYLES.map((e) => [e.id, e]));

export function editorStyle(id: string): EditorStyle {
  return EDITOR_BY_ID.get(id as EditorStyleId) ?? EDITOR_BY_ID.get("vscode")!;
}

/**
 * The segments a mode-line editor shows on the left.
 *
 * Returned as data rather than drawn here so the renderer can colour them from
 * the theme: the mode block takes the theme's accent, the rest step down from
 * it, which is how every lualine configuration in the wild looks.
 */
export function modeSegments(ctx: StatusContext): Array<{ text: string; weight: 0 | 1 | 2 }> {
  return [
    { text: "NORMAL", weight: 0 },
    { text: ctx.branch || "main", weight: 1 },
    { text: ctx.file, weight: 2 },
  ];
}
