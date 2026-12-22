# Workshop V1.2

A landscape-first prototype bench for the Galaxy Tab and desktop. Sketch an idea, block out its size in 3D, and give the first build step a test and a fallback. This is a scratchpad, not CAD or a physics simulator.

## Run it

No build step or dependencies. Serve this folder over HTTP:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000/ on that computer. On an HTTPS host such as GitHub Pages, the browser can install the app and cache it for offline use after the first visit. To host a copy from this repository, in GitHub **Settings → Pages**, select **Deploy from a branch**, **main**, **/(root)**.

## Try a first project

1. Choose **Load example** for a generic reflection viewer, or **New** for a blank project.
2. **Sketch:** draw with the S Pen, touch, or a mouse. Enable **Pen-only** to ignore touch in drawing tools if your hand leaves stray marks. Use **Pan** to move or pinch; use **Fit** to center the drawing. The grid shows the approximate footprint scale in the current units.
3. **Sketch to model:** draw a **Box**, **Square**, or **Ellipse**, then tap **Pull into 3D**. Drag the mint **↕ Pull** handle up to set height, or use **Make cube** for a square. Later, tap the source shape with **Select / move** to reopen or move the linked footprint. Width and depth edits in Model update the source outline. This is a flat starting footprint, not a projection of an already rotated part. Freehand strokes stay as notes.
   - **Snap centers & edges** adds alignment guides as you move shapes. **Snap to grid** is optional. Use **Multi-select** to pick individual outlines or **Select all shapes**. **Pull N into 3D** keeps their positions; **Stack in 3D** centers them largest-to-smallest and keeps tiers supported when heights change.
4. **Model:** add and tap parts, orbit by dragging, and edit real dimensions in the inspector. Positive X/Y/Z values move the part's center. Units change the display, not the model. Visible box faces have separate handles; drag along a handle’s arrow to resize from that face while its opposite side stays put. Connections are visual links, not physical constraints.
5. **Build:** add a step with an observable test and a fallback. Choose another step under **Depends on** to see which work should happen first.
6. **Export** saves the selected project as JSON. **Import** opens it as a separate project, including on another device. Projects autosave in the current browser profile only; there is no account, sync service, telemetry, or backend. Keep JSON backups before clearing browser data.

The sample contains illustrative dimensions and does not include external assets.
