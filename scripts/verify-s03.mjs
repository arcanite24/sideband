import { createMainRuntime } from '../dist/src/main.js';

const runtime = createMainRuntime();
await runtime.start();

const snapshot = runtime.getState();
const sessionPack = snapshot.plugins.find((plugin) => plugin.pluginId === 'session-pack');

if (!sessionPack) {
  throw new Error('Expected built-in session-pack plugin in runtime snapshot.');
}

if (sessionPack.lifecycle !== 'ready') {
  throw new Error(`Expected session-pack lifecycle ready, received ${sessionPack.lifecycle}.`);
}

if (!Array.isArray(snapshot.plugins) || snapshot.plugins.length === 0) {
  throw new Error('Expected runtime snapshot to publish plugin diagnostics.');
}

if (!snapshot.plugins.every((plugin) => typeof plugin.pluginId === 'string' && typeof plugin.health === 'string')) {
  throw new Error('Expected plugin diagnostics to include plugin id and health.');
}

runtime.stop();
console.log('S03 verification passed: plugin diagnostics are published in the host runtime snapshot.');
