# Roots brand assets

## Active mark

Roots now uses `mockup-tree-mark.png`, the antique-gold tree-and-roots emblem
from the MyFamilyTree concept renders. It is the active header, browser-tab,
and Apple touch icon, preserving visual continuity with the mock-up direction.

The earlier generated root-ring and Lucide fork families remain below as
archived, reversible artwork and are no longer active application marks.

The active emblem was reproduced from the supplied MyFamilyTree concept render
with the built-in image-generation tool, isolated on a flat magenta background,
then converted locally to a transparent PNG. The production master contains no
rendered wordmark or private family material.

The archived Roots mark is an original **root-ring** emblem. Three lineage rings resolve
into downward root paths around one aqua connection point; the small central
shoot suggests growth. The shape is intentionally simpler and more geometric
than a literal family tree so it remains recognizable at favicon size.

## Palette

- Antique gold: `#D7AD51` (the generated gold contains subtle tonal variation)
- Connection aqua: `#63C8C0`
- Wordmark ivory: `#F4EEE2`
- Recommended dark field: `#031511`

## Files

| File | Dimensions | Intended use |
| --- | ---: | --- |
| `mockup-tree-mark.png` | 1254 x 1254 | Active transparent header master |
| `mockup-tree-favicon-32.png` | 32 x 32 | Active browser favicon |
| `mockup-tree-apple-touch.png` | 180 x 180 | Active Apple touch icon |
| `myfamilytree-tree-mark.svg` | 24 x 24 viewBox | Archived Lucide fork mark |
| `myfamilytree-tree-apple-touch.png` | 180 x 180 | Archived Lucide fork touch icon |
| `roots-mark.png` | 1024 x 1024 | Transparent square master |
| `roots-lockup.png` | 655 x 320 | Transparent horizontal header lockup |
| `favicon-32.png` | 32 x 32 | Browser favicon |
| `icon-64.png` | 64 x 64 | Small UI and high-density favicon |
| `apple-touch-icon.png` | 180 x 180 | Apple touch icon source |
| `icon-192.png` | 192 x 192 | PWA / social icon |
| `icon-512.png` | 512 x 512 | PWA / app / social master |
| `roots-mark-chroma-source.png` | 1254 x 1254 | Original generated artwork on chroma key |

All production assets have transparent backgrounds and transparent corner
pixels. The compact mark was visually checked at 32, 64, 192, 320, and 512 px
on the recommended dark field.

The lockup uses New York, an editorial display face available on macOS, rendered
into the PNG so it has no runtime font dependency. Keep clear space around the
mark equal to at least the diameter of the aqua node.

## Generation provenance

The emblem artwork was generated with the built-in image generation tool using
the supplied concept screens only as palette and mood references. The prompt
specified an original circular root-ring, no text, no literal tree canopy, no
family crest, no DNA helix, and no copying of the reference tree emblem. It was
generated against a flat magenta chroma key, converted locally to alpha, then
trimmed, padded, and resized with Lanczos resampling. The `Roots` wordmark was
rendered separately to keep the spelling and letterforms deterministic.

## Limitation

These are high-resolution raster masters, not vector paths. Use
`roots-mark.png` as the resizing source; do not upscale the smaller variants.
