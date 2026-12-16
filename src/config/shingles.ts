/**
 * Shingle options shown in the color picker. Sample lines until the team
 * confirms what Teal Roofing offers (open question in PRODUCT_SPEC.md).
 * Swatch hexes are approximations for the picker only.
 */
export type ShingleLine = { manufacturer: string; productLine: string; colors: { name: string; hex: string }[] };

export const SHINGLE_LINES: ShingleLine[] = [
  {
    manufacturer: "GAF",
    productLine: "Timberline HDZ",
    colors: [
      { name: "Charcoal", hex: "#3A3B3D" },
      { name: "Weathered Wood", hex: "#6B6155" },
      { name: "Pewter Gray", hex: "#7D8085" },
      { name: "Barkwood", hex: "#5A4636" },
      { name: "Hickory", hex: "#7A5A3E" },
      { name: "Slate", hex: "#4F5A63" },
    ],
  },
  {
    manufacturer: "Owens Corning",
    productLine: "Duration",
    colors: [
      { name: "Onyx Black", hex: "#1E1F21" },
      { name: "Driftwood", hex: "#7B6D5E" },
      { name: "Estate Gray", hex: "#5E6266" },
      { name: "Teak", hex: "#6E5240" },
      { name: "Brownwood", hex: "#4E3B2E" },
    ],
  },
];
