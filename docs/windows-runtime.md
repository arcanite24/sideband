# Windows Runtime Wiring

This project now has a production runtime boundary that no longer boots through the test harness.
What it still needs on a real Windows machine is external helper wiring for controller input,
session probing, and overlay open/focus behavior.

## Environment Variables

- `SIDEBAND_CONTROLLER_BRIDGE_COMMAND`
  A long-running command that writes newline-delimited JSON input snapshots to stdout.
- `SIDEBAND_OPEN_OVERLAY_COMMAND`
  Command used to open the overlay window or shell.
- `SIDEBAND_FOCUS_OVERLAY_COMMAND`
  Command used to focus the overlay after it has opened.
- `SIDEBAND_SESSION_PROBE_COMMAND`
  Command that prints one JSON session payload and exits.
- `SIDEBAND_SESSION_CONTEXT_PATH`
  Path to a JSON file containing one session payload. Used instead of the probe command when set.
- `SIDEBAND_SESSION_POLL_MS`
  Polling interval for the session probe. Defaults to `5000`.
- `SIDEBAND_STATE_DIR`
  Directory used for persisted runtime diagnostics.

## Controller Bridge Contract

`SIDEBAND_CONTROLLER_BRIDGE_COMMAND` must stay running and emit JSON lines like:

```json
{"buttons":["L3","R3"]}
```

Only the `buttons` array is currently consumed. The production input adapter will forward each line into the summon detector.

## Session Probe Contract

The probe command or JSON file must produce a single object like:

```json
{
  "phase": "active",
  "availability": "available",
  "message": "Moonlight session detected.",
  "title": "Living Room PC"
}
```

Supported fields:

- `phase`: `unknown`, `inactive`, or `active`
- `availability`: `unavailable`, `degraded`, or `available`
- `message`: human-readable host message
- `title`: optional shorthand for the active session title
- `activeSession.title`: optional explicit active session title

If the probe fails, the runtime now publishes an honest degraded host-session-probe state instead of keeping the synthetic fixture.

## Overlay Commands

The production summon port runs shell commands rather than test hooks when commands are configured.

Suggested packaging flow on Windows:

1. Start the resident host process.
2. Start the controller bridge helper.
3. Configure the overlay open/focus commands to launch and foreground the packaged shell.
4. Configure either a session probe command or a session context JSON file source.
5. Verify the live checks in `.gsd/milestones/M001/slices/S05/S05-EVIDENCE.md`.

## Current Limit

This repository now provides the runtime contracts and wiring points, but it still does not include
the concrete Windows helper implementations themselves. Live Windows validation remains required.
