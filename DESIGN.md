# DESIGN.md — Inpoint landing page

The visual spec for the landing page (`index.html`, `landing/`). The editor's own tokens live in
`design/tokens.json`; the landing page reuses the same brand (Graphite surfaces, the orange brand
colour, Geist, Instrument Serif) so the page and the product read as one thing.

## Direction

- **Design read:** a free, open-source video editor that runs in the browser, for people making
  short videos (Reels, TikTok, Shorts), including Arabic and Egyptian creators, and for the
  developers and hiring managers who look at the code. The page's one job: get a click on
  **Open the editor**.
- **Name:** *Cinema workbench*.
- **Macrostructure:** Workbench. The real editor is the hero, on a dark stage with a soft warm
  light behind it; the page then walks the workflow (clip → Reel → export) as a narrative.
- **Type personality:** serif-editorial display over a technical grotesk, with mono for meta:
  Instrument Serif for the headline and section titles, Geist for everything else, Geist Mono for
  timecodes, labels and small facts. Three roles, two families plus mono.
- **Palette family:** dark technical. Charcoal neutrals (never `#000`), one phosphor-orange accent
  used only on the primary action and links, under 5% of any viewport.
- **Motion character:** restrained. A 12px fade-rise on section entry (600ms, house ease-out),
  hover and focus feedback under 200ms, everything inside `prefers-reduced-motion`.
- **Signature element:** the stage light. One warm radial glow behind the hero screenshot, the
  same light the editor's preview uses. Spent once; nothing else glows.
- **Rejected default:** centered hero with an eyebrow pill, Inter, an indigo gradient, three equal
  feature cards and a nameless logo strip.

## Tokens (roles, not values)

```yaml
color:
  background: "#0e0e10"         # the page
  surface: "#161619"            # raised panels, the screenshot frame
  surface-2: "#1d1d21"          # hover, chips
  border: "#2a2a30"             # hairlines, decorative only
  border-strong: "#4a4a52"      # control outlines (3:1)
  foreground: "#ededef"         # body and headings (15.9:1 on background)
  muted-foreground: "#a1a1aa"   # secondary text (7.6:1 on background)
  accent: "#ff6a3d"             # primary CTA fill, links, focus ring
  accent-foreground: "#1b0d07"  # text on accent (7.3:1)
type:
  display: "Instrument Serif, Georgia, serif"   # h1, h2 only
  body: "Geist, system-ui, sans-serif"
  mono: "Geist Mono, ui-monospace, monospace"   # meta, timecodes, labels
  scale: [14, 17, 21, 34, "clamp(44px, 7vw, 84px)"]   # ≤5 sizes, ~1.25 ratio; body 17px
  line-height: { body: 1.6, display: 1.05 }
  measure: 62ch
space: [4, 8, 16, 24, 32, 48, 64, 96, 128]   # 8px grid; 96–128px between sections
radius: { control: 8px, frame: 16px }         # one system: controls 8, screenshots 16
motion: { enter: "600ms cubic-bezier(0.16, 1, 0.3, 1)", feedback: "160ms" }
```

## Rules

- The accent appears only on the primary button ("Open the editor"), text links and the focus
  ring. Section headings stay white.
- Real product screenshots only, taken from the editor itself. No stock photos, no illustrations,
  no device mockups with fake UI.
- Separation by spacing and hairlines, not shadows. The one shadow is the hero frame's.
- Every claim on the page is a product fact that can be checked in the code or the app. No
  invented numbers, testimonials or urgency.

## Don'ts

- No gradient text, no glassmorphism on the landing page, no glow except the hero stage light.
- No eyebrow pills above headings, no centered hero, no section-number eyebrows.
- No equal three-card feature grid; features are narrated inside the workflow.
- No icon walls of thin-line icons.
- No italic headings (Instrument Serif is used upright).
- No logo strip, star ratings or "trusted by" claims: there is no such proof yet.
- Nothing pure black or pure white.
