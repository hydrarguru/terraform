# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

Version numbers come from the `chore: bump version` commits. Earlier work is grouped under the next version that was tagged in the history.

## [Unreleased]

### Changed

- Custom cursors have a macOS look: solid shapes with a white rim and a soft shadow. On maps they take the color of the selected layer again, and elsewhere they use the accent color.
- Custom cursors now cover the whole app, including buttons, text fields, panels, dialogs and the 3D view.
- The hand cursor closes when you grab the map or the 3D view and opens again when you let go.
- The Outline cursor style is turned off for now, so custom cursors always use the Filled style.
- The nine furniture and fixture models have more detail and smoother round parts. The shelf and chair are modelled at the size they take on the map, so they no longer look stretched.

## [1.22.0] - 2026-12-21

### Added

- 3D view: press `V` or use the toolbar button for free movement. Use WASD to move and drag to look around.
- Connect interiors on the same map from the connections panel or the context menu, and disconnect them again. Links are drawn on the map and saved with it.
- Generate an interior from selected shapes, which bakes them into one interior and keeps its connections.
- Drop materials on interior maps and onto walls in the 3D view.
- The 3D interior view uses nine furniture and fixture models for generated rooms and manually placed furniture.
- Choose furniture in the 3D interior view and click to place it. Drag a piece to move it. Press R or Shift+R to turn it by 45°.
- The top-left 3D toolbar lets you duplicate and delete furniture. Use the colored handles to move, rotate and scale a selection along each axis.
- Shift-click furniture to edit multiple pieces together. A translucent preview follows the pointer before placement.
- Press R or Shift+R while placing furniture to turn the preview by 45°. The chosen piece stays active so you can place several copies, and Esc finishes.
- Rename interior layers by double-clicking a layer name or with the pencil button.

### Changed

- Each generated interior now uses one layer instead of three. Floors, walls and fixtures are marked on each shape, so you can hide or lock a whole interior at once. Maps saved earlier still open and render as before.
- Furniture goes into the interior whose floor you click on.
- Shapes you draw on an interior map show in 3D: lines and unfilled outlines become walls, and filled shapes become props. Merged floors stay floors.
- Rename fields in the layers panels no longer show a focus outline.

### Fixed

- Rename in the context menu now works on interior maps.
- 3D maps focus on the nearest object.
- Sea shapes can be merged.
- Custom cursors use the accent color and stay visible in the materials pane.

## [1.21.1] - 2026-12-18

### Fixed

- App: the Windows build uses a 256 px icon, so the release builds again. 1.21.0 was tagged but never released.

## [1.21.0] - 2026-12-18

### Added

- Map: Free Paint (`B`) blends solid colors and saved materials inside selected map shapes. Scroll to resize the brush, and hold Shift while scrolling to change opacity.
- Map: draw roads, highways, tracks, trails, rivers and borders with the Path tool (`L`). Paths snap to nearby anchors, and Layers now toggles with `K`.
- Map: a 3D view of the world map’s terrain and of interior maps.
- Map: browse and download Patch materials in Material Browser, and delete downloads you no longer need. Drag a saved material from the Materials panel onto shapes to preview and apply it, then set its scale from the shape toolbar.
- Entries: only place, city, castle, port, ruins, village, temple, tavern and dungeon entries can have an interior map. Other types no longer show the interior controls.
- Entries: a Preview interior button shows the entry's interior map in a pane on the right. It is greyed out when the entry has no interior drawn.
- Map: Ungroup in the context menu splits grouped shapes apart.
- Map: the interior layers pane lists the active layer's objects to select and rename.
- Map: Shift in the scale tool shows its own stretch cursor.
- Map: cut, copy and paste (Ctrl/Cmd + X, C, V) for shapes and markers. The clipboard works across maps, so interior pieces can move between interior maps and the world map. Paste lands at the view centre on the active layer.
- Map: holding Shift while dragging with the scale tool stretches the side nearest the pointer, keeping the opposite side fixed.
- Map: clicking a door with the scale tool selects just that door frame, so Shift-dragging a side changes its width.

### Changed

- Map: the Grid button has a size menu. Regenerate, Merge and Delete move out of the map bar and stay in the context menu and keyboard shortcuts.
- App: buttons and context menu items have icons, which Settings can hide.
- Map: click an individual topography contour to select it, or click exposed land to select the whole terrain group.
- App: the desktop icon matches the globe in the startup animation.
- Map: Generate interior gives each piece of furniture its own group, so furniture can be moved apart from the plan.
- Map: terrain generation items in the context menu are greyed out in the interior view.
- App: the map views and three.js load on demand, which halves the startup bundle.
- Map: the terrain and interior generators no longer pick a material. Apply materials on the map instead.
- App: dialogs have a close button in their header.

## [1.17.0] - 2026-12-16

### Added

- Entries: tags are edited as chips with autocomplete from the tags already in use.
- Map: placing a marker opens the edit marker dialog.
- Map: a shape tool (U, again to cycle) draws circles, triangles and squares by dragging a box.
- Map: direct select can multi-select, insert and delete points, and marquee-select points. Point selection is kept per shape, and the pen start point is marked.
- Map: adjustable grid helper lines, with a button to show or hide them.
- Map: generated islands can have topography bands. Any landmass can get topography from the context menu, with a choice of level count.
- Map: interior maps open in their own view with a fixed Floors, Walls and Doors & fixtures layers pane. The world map toolbar has an Interior maps button to open any entry's interior map.
- Map: the Generate interior dialog is laid out like Generate terrain, with a live preview and sliders for room size, number of rooms, outside doors, extra doors and windows. Windows are new.
- Map: Generate interior furnishes each room with tables and chairs, beds, chests, shelves and barrels, drawn as shapes on the Doors & fixtures layer. Furniture avoids doors and fixtures, and city blocks stay empty.
- Map: the interior view has a Furniture tool (F, again to cycle) for placing tables, chairs, beds, chests, shelves and barrels by clicking. Pieces go on the Doors & fixtures layer, one group each.
- Map: the marker dialog can create a new entry named after the label and link it to the marker. Removing a marker with a linked entry asks whether to delete the entry too, and the Delete key now asks first.
- Map: Generate interior creates a seeded floor plan (tavern, house, shop, keep or city block, in three sizes) as editable shapes on three new layers: floors, walls, and doors and fixtures. Doors are door frames cut into the walls; the bar, hearth and stairs are drawn shapes, so the plan carries no markers.
- Map: each entry can have its own interior map, opened from Open interior map on the entry's world marker and stored as `maps/interiors/<entry>.svg`. Renaming the entry renames its interior map.

### Fixed

- Moving the sea now moves markers over open water with it and leaves land markers in place.
- Merging objects drops their topography bands.
- Topography bands are rounded with exact distance.
- Renaming an entry now relinks the markers that point to it in the world map and in every interior map, so they keep opening the entry and its interior map.

## [1.16.0] - 2026-12-15

### Added

- Stable builds check GitHub Releases for updates on launch and offer a restart once one is downloaded; Settings has a Check for updates button.

## [1.15.0] - 2026-12-15

### Fixed

- Closing the window saves the open entry first. If the save fails, the window stays open and shows the error; closing again closes without saving.
- Editor: single line breaks in the text now show as line breaks in Read and Split.
- A new layer no longer reuses the colour of an existing layer.

### Added

- Windows: a frameless window with custom minimize, maximize and close controls.
- The map view is remembered per world, so the app reopens on the map if that is where you left it, alongside the open entry tabs and the selected tab.
- Editor: lists continue on Enter, numbered lists increment, Tab and Shift+Tab nest and un-nest items (ordered sublists start at 1 and outdented items continue the parent numbering), and Enter on an empty item leaves the list. Tab keeps focus in the editor and indents plain lines by two spaces. The list buttons number lines sequentially and convert between bullet and numbered lists.
- Settings: an interface font for the whole app, plus separate writing and reading fonts (Epilogue, Inter, Literata, Newsreader and JetBrains Mono) in Settings, each option shown in its own font.
- Editor: Split mode shows the text and the preview side by side; drag the right edge of the text pane to resize it. Switching between Read, Write and Split is animated.
- Entry list: rename and delete buttons on each row (delete asks for confirmation), roomier less rounded rows, and the choose-folder button moved next to Map.
- Editor: drag the left or right edge of the text pane to widen or narrow it; the width is remembered.
- Editor: keyboard shortcuts for every formatting button, shown in the button tooltips. Bold is now Cmd/Ctrl+B while typing, instead of toggling the sidebar.
- Editor: word and character count in the bottom right corner, and the save status shows the time of the last save.
- Eight more marker types: village, temple, tavern, dungeon, battle, mountain, forest and camp.
- Markers pane under the layers pane: go to or delete a marker, change its colour, and toggle markers and their labels on the map. Markers are drawn as solid discs in their colour, and the marker dialog shows each type's icon in its dropdown.
- Rename objects from the layer list or the context menu.
- Drag layers in the layers pane to reorder them. Locked layers can't be moved, and layers keep their colour when reordered.
- Markers sitting on an object move with it when the object is dragged.
- Marker types: place, character, faction, event, city, castle, port and ruins. A pill bar at the top center lists them while the Marker tool is active, `M` again cycles (`Shift+M` goes back), and the custom cursor and map pins show the chosen type's icon. The marker dialog can change a marker's type.
- Markers on the map: a Marker tool (M) drops pins on the active layer. Select, drag and delete them, link a marker to an entry or leave it plain, and double-click a linked marker to open its entry.
- Lock shapes with Cmd/Ctrl+L or the context menu. Locked shapes get a dashed outline and a lock icon, and an option keeps locked outlines always visible.
- Live terrain preview in the generate dialog, with a water toggle and lake preview on land.
- Gradient noise generation with roughness and coast warp sliders.
- Voronoi and cellular generation methods, with feature size, land amount and clustering sliders.
- Two-column generate dialog with a larger preview, separators and slider info tooltips.
- Keyboard navigation for dialogs, dropdowns and lists.
- Transitions for the sidebar, dialogs and layers panel, plus a map sidebar overlay with a backdrop.

### Changed

- The splash globe is in colour: a shaded ocean with solid green dotted continents, replacing the wireframe.
- Development: oxlint and oxfmt are dev dependencies, `bun run format` formats the code, and checkouts use LF line endings on every platform.
- Open tabs: the close button is part of the tab.
- The world folder button is now an icon beside the world name, replacing the path at the bottom of the sidebar.
- Rename an entry by clicking its title. Enter or clicking away saves, Escape cancels. The Rename button is gone.
- Links in read mode use dotted underlines.
- The map canvas repaints synchronously on resize.
- The map bar toggle is aligned with the sidebar toggle.
- The generate dialog's cancel button is red.

## [1.8.0] - 2026-12-14

### Added

- Markers sitting on an object move with it when the object is dragged.
- Map editing tools, terrain presets, lakes, sea and layer colours.
- Marquee select, a globe splash, and the sidebar closing when the map opens.
- Rotate and scale tools with custom cursors, a per-tool top pill for their controls, and a rotation snap toggle.
- Merge layer choice, a reworked layers panel and a reworked generate dialog.
- Cursor fill option, grouped context menu with undo/redo, recenter zoom, tool toggle.
- Spacebar recenter, sea in the canvas context menu, per-layer object list, and the option to delete the last layer.
- Sea around the selection, pan cursor and Cmd+Backspace delete on macOS.
- Chunked world map generator with painting, later replaced by a vector canvas.
- oxfmt configuration.

### Changed

- Selection outline is thinner, with no halo. Layer outlines are off by default.
- Pane shadows removed.

### Fixed

- Generating from the context menu works.
- Select-mode outline is stronger, and the rotate select is styled.
- The context menu no longer focuses its first item on open.

## [1.5.0] - 2026-12-11

### Added

- Markers sitting on an object move with it when the object is dragged.
- Settings window, zoom shortcuts and saved tabs.

## [1.4.0] - 2026-12-11

### Added

- Markers sitting on an object move with it when the object is dragged.
- Tabs for switching between open entries.
- Icons, an accent colour picker, and a fix for line formatting selection.

### Changed

- The right rail starts closed for every entry.

### Fixed

- `hutch.lock` is synced with `package.json` dependencies.

## [1.2.0] - 2026-12-11

### Added

- Markers sitting on an object move with it when the object is dragged.
- Entry parsing and serialization, a world file module, a world index with rename planning, and a service and RPC bridge.
- Entry list with search and filters.
- Editor, preview and writing prompts.
- Backlinks, rename and delete.
- Image paste and preview.
- Collapsible sidebar with persisted state and a toggle shortcut.
- Single editor pane with a write and preview toggle.
- Link suggestions while typing a wikilink, shown in a dropdown anchored to the caret.
- Formatting toolbar and a native macOS window and menu.
- Collapsible right rail for links and prompts, with a shortcut.
- MIT license and a README.

### Changed

- Entry type is locked after creation.
- Editor restyled in the Ink direction, with backlinks and prompts moved to a right-hand rail.
- Project renamed to Terraform.

### Fixed

- Unsafe preview links, in-flight save ordering and scalar tags.
- Unsaved edits are kept when a save, rename or world switch fails, and the editor stays on the entry.
- The write caret is tracked, so toggling preview does not reset it.
- The stored type is kept when saving an entry whose read fails.

[Unreleased]: https://github.com/hydrarguru/terraform/compare/v1.22.0...HEAD
[1.22.0]: https://github.com/hydrarguru/terraform/compare/v1.21.1...v1.22.0
[1.21.1]: https://github.com/hydrarguru/terraform/compare/v1.21.0...v1.21.1
[1.21.0]: https://github.com/hydrarguru/terraform/compare/v1.17.0...v1.21.0
[1.17.0]: https://github.com/hydrarguru/terraform/compare/v1.16.0...v1.17.0
[1.16.0]: https://github.com/hydrarguru/terraform/compare/v1.15.0...v1.16.0
[1.15.0]: https://github.com/hydrarguru/terraform/compare/v1.8.0...v1.15.0
[1.8.0]: https://github.com/hydrarguru/terraform/compare/v1.5.0...v1.8.0
[1.5.0]: https://github.com/hydrarguru/terraform/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/hydrarguru/terraform/compare/v1.2.0...v1.4.0
