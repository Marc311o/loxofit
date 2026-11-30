import type { SxProps, Theme } from "@mui/material";

/** One RIR button per value 0-4+. */
export const RIR_BUTTON_WIDTH = { xs: 26, sm: 32 } as const;
const RIR_WIDTH = { xs: 5 * RIR_BUTTON_WIDTH.xs, sm: 5 * RIR_BUTTON_WIDTH.sm };

/** # | kg | reps | RIR | tick - shared by the header row and the set rows. */
export const SET_GRID: SxProps<Theme> = {
  display: "grid",
  gridTemplateColumns: {
    xs: `20px minmax(44px, 1fr) minmax(40px, 0.8fr) ${RIR_WIDTH.xs}px 40px`,
    sm: `28px minmax(64px, 1fr) minmax(56px, 1fr) ${RIR_WIDTH.sm}px 44px`,
  },
  columnGap: { xs: 0.75, sm: 1.25 },
  alignItems: "center",
};
