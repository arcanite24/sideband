# TODO

## Repo Tasks

### 1. Baseline hygiene

- [x] Fix the TypeScript/build hygiene issues so `npm run build` and `npm test` are reliable local checks.
- [x] Keep the milestone status honest: automated tests prove the runtime contract, not live Windows host behavior.

### 2. Replace the harness entrypoint with a production runtime path

- [x] Stop booting the app from `createRuntimeAssemblyHarness()` in the normal runtime path.
- [x] Keep the harness available as test support instead of the main runtime implementation.
- [x] Add a production `InputAdapter` path that can ingest controller events from an external bridge command.
- [x] Add a production `SummonPort` path that can open/focus the overlay through configured shell commands.

### 3. Implement host session/runtime integrations

- [x] Replace the synthetic main-runtime session fixture with a host-side session probe service.
- [x] Define the resident host startup/shutdown dependency graph for controller bridge plus session monitoring.
- [x] Add packaging/runtime boot instructions for a packaged Windows build in [docs/windows-runtime.md](/Users/brandonalamgarcianeri/code/handheld-helper/docs/windows-runtime.md).

### 4. Make persistence durable

- [x] Implement a file-backed `RuntimeDiagnosticsPersistence`.
- [x] Wire restart and recovery state through on-disk storage in the main runtime path.
- [x] Add verification for persisted diagnostics behavior.

### 5. Close the fake plugin-pack gap

- [x] Decide the first-party pack shape: one built-in plugin with multiple real surfaces.
- [x] Make the implementation match the accepted scope for Quick Actions, Session Status, Speedhack, Profiles / Shortcuts, and Diagnostics / Debug.
- [x] Remove renderer-only static surface definitions and consume manifest-driven plugin surfaces instead.

## Windows Resume Notes

Read these first on the Windows host:

1. [README.md](README.md)
2. [docs/windows-runtime.md](docs/windows-runtime.md)
3. [TODO.md](TODO.md)
4. `.gsd/milestones/M001/slices/S05/S05-EVIDENCE.md`

Current repo truth before moving:

- `npm run build` passes.
- `npm test` passes.
- The product name is now `Sideband`.
- The normal runtime path is production-oriented and no longer boots through the test harness.
- The remaining work is external Windows helper wiring plus live evidence capture.

Important runtime context for the next agent:

- The canonical env vars are `SIDEBAND_*`.
- Backward-compatible fallbacks for `HANDHELD_HELPER_*` still exist in code. Do not remove them until the Windows helper wiring is working and the live evidence is recorded.
- Controller input is expected from `SIDEBAND_CONTROLLER_BRIDGE_COMMAND` as newline-delimited JSON like `{"buttons":["L3","R3"]}`.
- Session state is expected from `SIDEBAND_SESSION_PROBE_COMMAND` or `SIDEBAND_SESSION_CONTEXT_PATH` as one JSON payload matching the contract in `docs/windows-runtime.md`.
- Overlay summon in production is expected from `SIDEBAND_OPEN_OVERLAY_COMMAND` and `SIDEBAND_FOCUS_OVERLAY_COMMAND`.
- Persisted diagnostics default to `~/.sideband/` unless `SIDEBAND_STATE_DIR` is set.

First concrete action on Windows:

1. Clone or move the repo onto the Windows host.
2. Run `npm install`, `npm run build`, and `npm test` there to confirm the repo is still healthy on Windows before wiring helpers.
3. Implement or connect the three missing helper paths:
   - controller bridge
   - overlay open/focus commands
   - session probe
4. Export the `SIDEBAND_*` env vars and launch the resident host process.
5. Verify the live summon path from the default controller chord before doing broader UI/plugin checks.

What to update after live work starts:

- Update `.gsd/milestones/M001/slices/S05/S05-EVIDENCE.md` with observed-pass or observed-fail results for the real Windows checks.
- Update `TODO.md` checkboxes in sections 6 and 7 as each external task is completed.
- If the Windows helper contract changes, update [docs/windows-runtime.md](docs/windows-runtime.md) immediately so the next handoff stays accurate.

Do not lose this context:

- The hardest remaining problem is no longer repo-local architecture. It is real Windows integration and proof.
- If the Windows host wiring exposes gaps in the current contracts, fix the contracts in code and docs, then rerun `npm run build` and `npm test` before recording evidence.
- Keep the milestone verdict conservative until the live host evidence is actually written down.

## Remaining External Work

These are the only unfinished items left. They require a real Windows environment or helper binaries/scripts outside this macOS repo workspace.

### 6. Wire concrete Windows helpers

- [ ] Provide a real Windows controller helper that feeds `SIDEBAND_CONTROLLER_BRIDGE_COMMAND`.
- [ ] Provide real Windows overlay open/focus commands for `SIDEBAND_OPEN_OVERLAY_COMMAND` and `SIDEBAND_FOCUS_OVERLAY_COMMAND`.
- [ ] Provide a real Moonlight/session detection source for `SIDEBAND_SESSION_PROBE_COMMAND` or `SIDEBAND_SESSION_CONTEXT_PATH`.

### 7. Capture live Windows validation evidence

- [ ] Run the packaged host on Windows.
- [ ] Verify summon from the default controller chord.
- [ ] Verify controller-only shell navigation.
- [ ] Verify packaged plugin action behavior.
- [ ] Verify restart plus persisted diagnostics visibility.
- [ ] Update `.gsd/milestones/M001/slices/S05/S05-EVIDENCE.md` with observed results.

## Current Truth

- [x] The repo builds cleanly.
- [x] The tracked test suite passes cleanly.
- [x] The normal runtime path is no longer the test harness.
- [x] Built-in shell surfaces now come from the plugin manifest/runtime snapshot instead of renderer-only constants.
- [ ] Real Windows host execution is still not proven end to end.
- [ ] Milestone M001 must remain `needs-attention` until live Windows evidence is recorded.
