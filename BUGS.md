# Bugs

## Priority legend

- **P0** data loss or security (fix immediately, patch release)
- **P1** a core flow is broken
- **P2** annoying
- **P3** polish

Every P0 and P1 fix ships with a regression test.

## Template

```
### BUG-000: short title
- Priority: P0 | P1 | P2 | P3
- Version:
- Device:
- Steps:
- Expected:
- Actual:
```

## Open

### BUG-001: lit tab label fails colour contrast
- Priority: P3
- Version: 2.3.0
- Device: all (axe check in e2e)
- Steps: open any tab, run axe
- Expected: the lit tab label meets 4.5:1 contrast
- Actual: the brand orange label on the light page is too faint; the app-shell e2e excludes it for now
