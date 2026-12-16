# DEVSPACE pane layout verification

Captured 2026-12-16 on the local Windows preview build/profile.

## Automated

```text
npm run typecheck                         passed
npm run tokens -- --check                 passed
npm run test:devspace                     31/31 passed
mach lint -l eslint -l stylelint zen/devspace zen/tests/devspace
                                          0 errors, 0 warnings
mach mochitest --headless zen/tests/devspace
                                          205 passed, 0 failed, 5 todo
                                          (210 subtests, 211 checks)
```

New browser coverage in `test_panel_geometry_corners_gap_and_stability`:

- Four equal 20 px corners on the AI host, Project Home, and webpage viewport.
- Docked gutter alignment: splitter starts at viewport right edge, ends at AI
  host left edge, hit width equals gutter width, and spans the full pane height.
- Viewport/Home and AI host share top and bottom alignment.
- Project Home bounds equal the viewport rect while AI is docked.
- Stable `#zen-tabbox-wrapper` parent across open, close, and docked/overlay.
- Overlay mode keeps outer top/bottom/right insets and equal corners.
- Opening/closing AI does not change Zen sidebar expanded state or empty-tab
  guard attributes.
- Closing restores the viewport width within 1.5 px and preserves corner
  definitions for the next open.

## Built-app geometry audit

Docked (preview window 1486x893):

```text
viewport: x=8  right=1150  top=39  bottom=885
splitter: x=1150..1158  height=846
AI host:  x=1158  right=1478  width=320  top=39  bottom=885
gutter:   8 px (matches --zen-element-separation)
corners:  viewport = AI host = Home = 20px on all four corners
parent:   #zen-tabbox-wrapper (unchanged after close)
```

Overlay (window resized to ~806x693 inner):

```text
wrapper:  x=8..798, y=39..685
AI host:  x=470..790, y=47..677, width=320
insets:   8 px right, 8 px top, 8 px bottom
splitter: collapsed/hidden
parent:   #zen-tabbox-wrapper (unchanged)
```

Close frame sampling showed monotonic track/host width decrease with no
negative widths, no layout oscillation, and viewport width returning to its
original value. The AI header remains 86 px docked and 54 px overlay; reduced
motion disables pane transitions.

## Contract

See `docs/devspace/DEVSPACE_PANE_LAYOUT.md` for the full pane radius, gutter,
state-machine, resize, and isolation contract.
