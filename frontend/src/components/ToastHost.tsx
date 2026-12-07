import { useEffect, useState } from "react";
import { Alert, Snackbar, useMediaQuery, useTheme } from "@mui/material";

import { onToast, type Toast } from "@/lib/toast";

const DURATION_MS = {
  success: 3500,
  info: 4000,
  warning: 6000,
  error: 6000,
} as const;

/** Shows the toasts one at a time, in order. */
export function ToastHost() {
  const [queue, setQueue] = useState<Toast[]>([]);
  const [closedId, setClosedId] = useState<number | null>(null);
  const current = queue[0];
  const open = current !== undefined && current.id !== closedId;
  const phone = useMediaQuery(useTheme().breakpoints.down("md"));

  useEffect(() => onToast((item) => setQueue((q) => [...q, item])), []);

  const close = () => {
    if (current) setClosedId(current.id);
  };

  function handleClose(_: unknown, reason?: string) {
    if (reason === "clickaway") return;
    close();
  }

  return (
    <Snackbar
      key={current?.id}
      open={open}
      autoHideDuration={current ? DURATION_MS[current.severity] : null}
      onClose={handleClose}
      anchorOrigin={{ vertical: phone ? "top" : "bottom", horizontal: "center" }}
      slotProps={{
        transition: { onExited: () => setQueue((q) => q.slice(1)) },
      }}
      // Above the bottom navigation on phones
      sx={phone ? { top: "calc(12px + env(safe-area-inset-top))" } : { bottom: 24 }}
    >
      {current && (
        <Alert
          severity={current.severity}
          variant="filled"
          onClose={close}
          sx={{ width: "100%", alignItems: "center" }}
        >
          {current.message}
        </Alert>
      )}
    </Snackbar>
  );
}
