import { useTheme, useMediaQuery } from "@mui/material";

/**
 * Responsive Dialog props (responsive foundation).
 *
 * MUI's `MuiDialog.defaultProps` cannot express a breakpoint-conditional `fullScreen`, so
 * this shared hook returns the props every app Dialog spreads onto `<Dialog {...props}>`:
 * below the `sm` breakpoint (phones) the dialog goes `fullScreen` for a native, non-cramped
 * form/confirm surface; at `sm+` it stays the centered desktop dialog, unchanged.
 *
 * Usage:
 *   const dialogProps = useResponsiveDialogProps();
 *   <Dialog open={open} onClose={onClose} {...dialogProps}> … </Dialog>
 *
 * The spread comes AFTER any `maxWidth`/`fullWidth` so those still apply at sm+ (fullScreen
 * simply supersedes them on xs).
 */
export function useResponsiveDialogProps(): { fullScreen: boolean } {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
  return { fullScreen };
}
