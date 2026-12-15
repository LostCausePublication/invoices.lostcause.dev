export const themeIds = ['classic', 'paper', 'ink', 'forest'] as const;

export type ThemeId = (typeof themeIds)[number];

export type PdfFont = 'sans' | 'serif';

export type ThemeColors = {
  accent: string;
  ink: string;
  background: string;
};

export type ThemePreset = {
  id: ThemeId;
  name: string;
  description: string;
  font: PdfFont;
  colors: ThemeColors;
};

export type ThemeState = {
  activeThemeId: ThemeId;
  overrides: Partial<Record<ThemeId, ThemeColors>>;
};

export type ResolvedTheme = {
  id: ThemeId;
  name: string;
  description: string;
  font: PdfFont;
  colors: ThemeColors;
  onAccent: string;
  rule: string;
  muted: string;
};

export const themes: ThemePreset[] = [
  {
    id: 'classic',
    name: 'Classic',
    description: 'White page, near-black ink, indigo accent. Sans serif.',
    font: 'sans',
    colors: { accent: '#6366f1', ink: '#111827', background: '#ffffff' },
  },
  {
    id: 'paper',
    name: 'Paper',
    description: 'Warm page, brown ink, clay accent. Serif.',
    font: 'serif',
    colors: { accent: '#8d4330', ink: '#3f2e22', background: '#f6f1e7' },
  },
  {
    id: 'ink',
    name: 'Ink',
    description: 'White page, black ink, no second color. Sans serif.',
    font: 'sans',
    colors: { accent: '#161616', ink: '#161616', background: '#ffffff' },
  },
  {
    id: 'forest',
    name: 'Forest',
    description: 'White page, dark ink, green accent. Sans serif.',
    font: 'sans',
    colors: { accent: '#10b981', ink: '#14241c', background: '#ffffff' },
  },
];

export function defaultThemeState(): ThemeState {
  return { activeThemeId: 'classic', overrides: {} };
}

export function themeById(id: ThemeId): ThemePreset {
  return themes.find((theme) => theme.id === id) ?? themes[0];
}

export function isThemeId(value: string): value is ThemeId {
  return themeIds.some((id) => id === value);
}

export function isHex(value: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(value);
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  return {
    r: Number.parseInt(hex.slice(1, 3), 16),
    g: Number.parseInt(hex.slice(3, 5), 16),
    b: Number.parseInt(hex.slice(5, 7), 16),
  };
}

export function mixHex(from: string, to: string, amount: number): string {
  const start = hexToRgb(from);
  const end = hexToRgb(to);
  const mix = (left: number, right: number) => Math.round(left + (right - left) * amount);
  return `#${[mix(start.r, end.r), mix(start.g, end.g), mix(start.b, end.b)]
    .map((channel) => channel.toString(16).padStart(2, '0'))
    .join('')}`;
}

export function contrastOn(hex: string): string {
  const { r, g, b } = hexToRgb(hex);
  const channel = (value: number) => {
    const unit = value / 255;
    return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  return luminance > 0.55 ? '#111111' : '#ffffff';
}

function colorsOrPreset(preset: ThemePreset, override: ThemeColors | undefined): ThemeColors {
  if (!override || !isHex(override.accent) || !isHex(override.ink) || !isHex(override.background)) {
    return preset.colors;
  }
  return {
    accent: override.accent.toLowerCase(),
    ink: override.ink.toLowerCase(),
    background: override.background.toLowerCase(),
  };
}

export function resolveTheme(state: ThemeState): ResolvedTheme {
  const preset = themeById(state.activeThemeId);
  const colors = colorsOrPreset(preset, state.overrides[preset.id]);
  return {
    id: preset.id,
    name: preset.name,
    description: preset.description,
    font: preset.font,
    colors,
    onAccent: contrastOn(colors.accent),
    rule: mixHex(colors.background, colors.ink, 0.18),
    muted: mixHex(colors.background, colors.ink, 0.62),
  };
}

export function selectTheme(state: ThemeState, id: ThemeId): ThemeState {
  return { ...state, activeThemeId: id };
}

export function setThemeColor(state: ThemeState, key: keyof ThemeColors, value: string): ThemeState {
  if (!isHex(value)) return state;
  const preset = themeById(state.activeThemeId);
  const next = { ...resolveTheme(state).colors, [key]: value.toLowerCase() };
  const overrides = { ...state.overrides };
  const matchesPreset =
    next.accent === preset.colors.accent && next.ink === preset.colors.ink && next.background === preset.colors.background;
  if (matchesPreset) delete overrides[preset.id];
  else overrides[preset.id] = next;
  return { ...state, overrides };
}

export function resetThemeColors(state: ThemeState): ThemeState {
  const overrides = { ...state.overrides };
  delete overrides[state.activeThemeId];
  return { ...state, overrides };
}

export function themeIsCustom(state: ThemeState): boolean {
  return Boolean(state.overrides[state.activeThemeId]);
}

export function coerceTheme(value: unknown): ThemeState {
  const source = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const active = typeof source.activeThemeId === 'string' && isThemeId(source.activeThemeId) ? source.activeThemeId : 'classic';
  const rawOverrides = source.overrides && typeof source.overrides === 'object' ? (source.overrides as Record<string, unknown>) : {};
  const overrides: ThemeState['overrides'] = {};
  for (const id of themeIds) {
    const entry = rawOverrides[id];
    if (!entry || typeof entry !== 'object') continue;
    const colors = entry as Record<string, unknown>;
    if (typeof colors.accent !== 'string' || typeof colors.ink !== 'string' || typeof colors.background !== 'string') continue;
    if (!isHex(colors.accent) || !isHex(colors.ink) || !isHex(colors.background)) continue;
    overrides[id] = {
      accent: colors.accent.toLowerCase(),
      ink: colors.ink.toLowerCase(),
      background: colors.background.toLowerCase(),
    };
  }
  return { activeThemeId: active, overrides };
}
