// Generates src/styles/tokens.css from design/tokens.json (the Inpoint design system).
// Run with `npm run tokens`. The output is committed so the app builds without this step.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tokens = JSON.parse(readFileSync(resolve(root, 'design/tokens.json'), 'utf8'));

const themes = tokens.color.themes.map((t) => t.id);
const [firstTheme] = themes;

/** Resolves a token value for a theme; `{name}` aliases become CSS variables. */
function valueFor(token, theme) {
  const raw = typeof token.value === 'string' ? token.value : (token.value[theme] ?? token.value[firstTheme]);
  const alias = /^\{(.+)\}$/.exec(raw);
  return alias ? `var(--${alias[1]})` : raw;
}

const themed = [...tokens.color.tokens, ...(tokens.shadow?.tokens ?? [])];
const blocks = themes.map((theme, i) => {
  const selector = i === 0 ? `:root,\n[data-theme='${theme}']` : `[data-theme='${theme}']`;
  const lines = themed.map((t) => `  --${t.name}: ${valueFor(t, theme)};`);
  return `${selector} {\n  color-scheme: ${theme === 'light' ? 'light' : 'dark'};\n${lines.join('\n')}\n}`;
});

const scalarFamilies = ['spacing', 'radius', 'size'];
const scalars = scalarFamilies.flatMap((family) => (tokens[family]?.tokens ?? []).map((t) => `  --${t.name}: ${t.value};`));
const fonts = Object.entries(tokens.type.families).map(([key, stack]) => `  --font-${key}: ${stack};`);

const styles = tokens.type.groups.flatMap((group) =>
  group.styles.map((s) => {
    const family = s.family ?? group.family;
    const rules = [
      `font-family: var(--font-${family});`,
      `font-size: ${s.fontSize};`,
      `line-height: ${s.lineHeight};`,
      `font-weight: ${s.fontWeight};`,
      s.letterSpacing ? `letter-spacing: ${s.letterSpacing};` : null,
      family === 'mono' ? 'font-variant-numeric: tabular-nums;' : null,
    ].filter(Boolean);
    return `.type-${s.name} {\n  ${rules.join('\n  ')}\n}`;
  }),
);

const css = [
  `/* ${tokens.name} — generated from design/tokens.json by scripts/build-tokens.mjs. Do not edit. */`,
  ...blocks,
  `:root {\n${[...scalars, ...fonts].join('\n')}\n}`,
  ...styles,
  '',
].join('\n\n');

writeFileSync(resolve(root, 'src/styles/tokens.css'), css);
console.log(`tokens.css written (${themed.length} themed tokens, ${scalars.length} scalars, ${styles.length} type styles)`);
