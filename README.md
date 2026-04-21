# Sideband

Sideband is a Windows host-side companion for Moonlight streaming sessions on Android handhelds.
The goal is a controller-summoned, controller-first overlay with a real plugin runtime, honest session awareness, and durable host diagnostics.

This README is for an engineer landing cold.
After reading it, you should be able to understand the current project shape, run the repo-local verification steps, and see which remaining tasks still require a real Windows machine.

## Scope

This project is intentionally host-only.
It runs on the Windows PC that Moonlight streams from and is meant to control host-side behavior there.
It is not an Android client app and it is not a general-purpose Windows handheld shell.

## Current Status

What is already true:

- The repo builds cleanly.
- The tracked test suite passes cleanly.
- The normal runtime path is no longer the test harness.
- The shell surfaces are manifest-driven through the built-in plugin pack instead of renderer-only constants.
- Runtime diagnostics persist on disk in the normal runtime path.
- A production runtime boundary exists for controller input, session probing, and overlay open/focus behavior.

What is not finished yet:

- The repo does not include the concrete Windows helper implementations for controller input, overlay control, or Moonlight session detection.
- Live Windows validation evidence has not been captured yet.
- The milestone should still be treated as `needs-attention` until those live checks are recorded.

## What The Project Contains

The current implementation is organized around four main pieces:

- A resident host runtime that owns lifecycle, summon handling, plugin state, recovery metadata, and diagnostics persistence.
- A production runtime environment that can be wired to external Windows helpers through environment-configured commands.
- A controller-first renderer shell that consumes runtime snapshots and exposes built-in plugin surfaces.
- A first-party session plugin pack that defines Quick Actions, Session Status, Speedhack, Profiles / Shortcuts, and Diagnostics / Debug through the same plugin/runtime contract.

## Local Development

Install dependencies:

```bash
npm install
```

Run the main local checks:

```bash
npm run build
npm test
```

Those checks validate the repo-local TypeScript, host runtime contract, renderer behavior, plugin runtime, persistence behavior, and documentation verifiers.

## Windows Runtime Integration

The production runtime is designed to consume external Windows helpers instead of embedding fake in-process hooks.

The main integration points are:

- `SIDEBAND_CONTROLLER_BRIDGE_COMMAND` for controller input events
- `SIDEBAND_OPEN_OVERLAY_COMMAND` for opening the overlay
- `SIDEBAND_FOCUS_OVERLAY_COMMAND` for focusing the overlay
- `SIDEBAND_SESSION_PROBE_COMMAND` or `SIDEBAND_SESSION_CONTEXT_PATH` for host session state
- `SIDEBAND_STATE_DIR` for persisted runtime diagnostics

For the exact contracts and packaging expectations, see the [Windows Runtime Wiring](docs/windows-runtime.md) guide.

## Remaining Work

The remaining unfinished work is external to this macOS repo workspace:

- implement the real Windows controller bridge helper
- implement the real Windows overlay open/focus wiring
- implement a real Moonlight session source
- run the packaged host on Windows and capture live summon, navigation, plugin, and restart evidence

The tracked checklist for that work lives in [TODO.md](TODO.md).

## Verification Snapshot

At the time this README was written, the repo-local verification path is:

```bash
npm run build
npm test
```

If those are green, the repository itself is in a healthy state.
That does not by itself prove live Windows behavior.
