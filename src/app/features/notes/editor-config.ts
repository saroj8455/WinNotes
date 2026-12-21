import type { EditorComponent } from '@tinymce/tinymce-angular';

/**
 * TinyMCE (self-hosted, GPL) configuration. See docs/editor.md.
 * - Files are copied from node_modules/tinymce to /tinymce by angular.json "assets".
 * - Code blocks: `codesample` plugin + the global Prism loaded by angular.json "scripts".
 * - Content look (lined paper) comes from assets/editor/paper-content.css + per-theme CSS variables.
 */
type InitOptions = EditorComponent['init'] & Record<string, unknown>;

export interface EditorTheme {
  dark: boolean;
  handwriting: boolean;
  /** Phone: one swipeable toolbar row instead of several wrapped ones. */
  handset?: boolean;
}

const LIGHT = {
  paper: '#fffdf8',
  ink: '#1f1e1d',
  'ink-muted': '#5e5d59',
  line: '#e6dfd1',
  'line-strong': '#cfc6b4',
  margin: '#e8a598',
  accent: '#a64d2a',
  'code-inline-bg': 'rgba(166, 77, 42, 0.10)',
};

const DARK = {
  paper: '#2b2a27',
  ink: '#eceae3',
  'ink-muted': '#b5b2a8',
  line: '#3a3834',
  'line-strong': '#57534b',
  margin: '#7a4436',
  accent: '#e59e7e',
  'code-inline-bg': 'rgba(229, 158, 126, 0.16)',
};

export const CODE_LANGUAGES = [
  { text: 'Plain text', value: 'none' },
  { text: 'TypeScript', value: 'typescript' },
  { text: 'JavaScript', value: 'javascript' },
  { text: 'HTML / XML', value: 'markup' },
  { text: 'CSS', value: 'css' },
  { text: 'SCSS', value: 'scss' },
  { text: 'JSON', value: 'json' },
  { text: 'Bash / Shell', value: 'bash' },
  { text: 'PowerShell', value: 'powershell' },
  { text: 'SQL', value: 'sql' },
  { text: 'Python', value: 'python' },
  { text: 'Java', value: 'java' },
  { text: 'C#', value: 'csharp' },
  { text: 'C', value: 'c' },
  { text: 'C++', value: 'cpp' },
  { text: 'Go', value: 'go' },
  { text: 'Rust', value: 'rust' },
  { text: 'YAML', value: 'yaml' },
  { text: 'Dockerfile', value: 'docker' },
  { text: 'Markdown', value: 'markdown' },
];

const fontCss = (pkg: string, weights: number[]) => weights.map((w) => `assets/fonts/${pkg}/latin-${w}.css`);

export function buildEditorInit(theme: EditorTheme, onSave: () => void): InitOptions {
  const vars = {
    ...(theme.dark ? DARK : LIGHT),
    font: theme.handwriting ? "'Patrick Hand', cursive" : "'Inter', 'Segoe UI', sans-serif",
    'font-size': theme.handwriting ? '20px' : '17px',
  };
  const cssVars = Object.entries(vars)
    .map(([k, v]) => `--${k}: ${v};`)
    .join(' ');

  return {
    license_key: 'gpl', // self-hosted under GPLv2+ (docs/decisions.md ADR-008)
    base_url: 'tinymce', // relative: works for http://localhost:4200 and file://
    suffix: '.min',
    skin: theme.dark ? 'oxide-dark' : 'oxide',
    content_css: [
      ...fontCss('inter', [400, 600, 700]),
      ...fontCss('patrick-hand', [400]),
      ...fontCss('jetbrains-mono', [400]),
      'assets/vendor/prism-tomorrow.min.css',
      'assets/editor/paper-content.css',
    ],
    content_style: `:root { ${cssVars} }`,
    height: '100%',
    resize: false,
    menubar: false,
    statusbar: false,
    branding: false,
    promotion: false,
    browser_spellcheck: true,
    contextmenu: false, // keep the native (spell-check) context menu
    plugins: 'lists advlist link autolink codesample code table searchreplace',
    toolbar:
      'undo redo | blocks | bold italic underline strikethrough | forecolor | ' +
      'bullist numlist | blockquote codesample | link table | searchreplace removeformat',
    toolbar_mode: theme.handset ? 'scrolling' : 'wrap',
    block_formats: 'Paragraph=p; Heading 1=h1; Heading 2=h2; Heading 3=h3; Preformatted=pre',
    codesample_global_prismjs: true,
    codesample_languages: CODE_LANGUAGES,
    link_default_target: '_blank',
    link_assume_external_targets: true,
    placeholder: 'Start writing…',
    setup: (editor: { addShortcut: (keys: string, desc: string, fn: () => void) => void }) => {
      // Ctrl+S inside the editor iframe (keystrokes there don't reach the main document).
      editor.addShortcut('meta+s', 'Save note', onSave);
    },
  };
}
