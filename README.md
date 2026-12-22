# Workshop V1.4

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
3. **Sketch to model:** Sketch is the front X/Y view. Draw a **Box**, **Square**, or **Ellipse**, select one or more profiles, and tap **Pull into 3D**. Parts keep the heights, offsets and gaps you drew. Draw touching outlines to make a stack; no separate stack command is needed. Initial depth is centered around Z=0 and can be adjusted by pulling a Z face.
   - Switch to **Select / move** and drag an outline corner to resize it. **Height = width** and **Width = height** square up the sketch before modeling. **3D depth** can independently follow either dimension. New parts share a depth center, not a front face.
   - **Snap centers & edges** shows alignment guides. **Snap to grid** is optional. Use **Multi-select** to pick outlines or **Select all shapes**.
   - Sketch position and height stay linked to the model's front elevation; depth is independent. The **Front** button in Model lines up the camera with Sketch. Freehand strokes remain drawings.
   - Existing models are preserved. Linked shapes made before V1.3 are redrawn from the front; unlinked sketch marks stay where they are.
4. **Model:** drag a part in **Move** to reposition it and drag empty space to orbit. Use **Move plane** to choose Front, Ground or Side. Enable **Multi-select** and tap parts, or select all, to drag a group. **Center depth** aligns selected parts to the active part’s depth center. **Undo** restores geometry and its linked outlines across Sketch and Model in this session. Tap a part to edit real dimensions in the inspector. Positive X/Y/Z values move the part's center. Units change the display, not the model. Visible box faces have separate handles; drag along a handle’s arrow to resize from that face while its opposite side stays put. Connections are visual links, not physical constraints.
5. **Build:** add a step with an observable test and a fallback. Choose another step under **Depends on** to see which work should happen first.
6. **Export** saves the selected project as JSON. **Import** opens it as a separate project, including on another device. Projects autosave in the current browser profile only; there is no account, sync service, telemetry, or backend. Keep JSON backups before clearing browser data.

The sample contains illustrative dimensions and does not include external assets.
