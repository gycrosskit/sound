// 用 SDK 的 TypeScript 转译器运行真实 ArkTS 源码；系统播放器由可控替身提供。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require(process.env.SOUND_TYPESCRIPT || '/Applications/DevEco-Studio.app/Contents/sdk/default/openharmony/ets/build-tools/ets-loader/node_modules/typescript');
const source = fs.readFileSync(path.join(__dirname, '../ohos/sound-native/src/main/ets/SoundPlayer.ets'), 'utf8');
const pending = [], timers = new Map();
let timerId = 0;
class Player {
  handlers = new Map(); released = false; plays = 0; seeks = []; state = 'idle';
  on(name, callback) { this.handlers.set(name, callback); }
  off(name) { this.handlers.delete(name); }
  emit(name, value) { if (name === 'stateChange') this.state = value; this.handlers.get(name)?.(value); }
  set url(value) { this.remoteUrl = value; this.emit('stateChange', 'initialized'); }
  set fdSrc(value) { this.descriptor = value; this.emit('stateChange', 'initialized'); }
  async prepare() { this.emit('stateChange', 'prepared'); }
  seek(value) { this.seeks.push(value); queueMicrotask(() => this.emit('seekDone', value)); }
  async pause() { assert.equal(this.state, 'playing'); this.emit('stateChange', 'paused'); }
  async play() {
    assert.ok(['prepared', 'paused', 'completed'].includes(this.state), `play is invalid in ${this.state}`);
    this.plays++; this.emit('stateChange', 'playing');
  }
  async release() { this.released = true; }
}
const deviceInfo = { sdkApiVersion: 19 };
const moduleExport = {};
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
  exports: moduleExport,
  require(name) {
    if (name === '@kit.BasicServicesKit') return { deviceInfo };
    if (name === '@kit.MediaKit') return { media: { createAVPlayer: () => new Promise(resolve => pending.push(resolve)) } };
    if (name === '@kit.ArkTS') return { url: { URL: { parseURL: value => new URL(value) } } };
    if (name === '@kit.AudioKit') return { audio: { StreamUsage: { STREAM_USAGE_GAME: 1 } } };
    if (name === '@kit.PerformanceAnalysisKit') return { hilog: { warn() {} } };
    throw new Error(`Unexpected runtime import: ${name}`);
  },
  setTimeout(fn) { const id = ++timerId; timers.set(id, () => { timers.delete(id); fn(); }); return id; },
  clearTimeout(id) { timers.delete(id); },
  Promise, Error,
});
const { SoundPlayer } = moduleExport;
const rendererExport = {};
const rendererSource = fs.readFileSync(path.join(__dirname, '../ohos/sound-native/src/main/ets/SoundModule.ets'), 'utf8');
vm.runInNewContext(ts.transpileModule(rendererSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, {
  exports: rendererExport,
  require(name) {
    if (name === './SoundPlayer') return moduleExport;
    if (name === '@kit.AudioKit') return { audio: { StreamUsage: { STREAM_USAGE_GAME: 1 } } };
    if (name === '@kuikly-open/render') return { KuiklyRenderBaseModule: class {
      onDestroy() { this.baseDestroyed = true; }
    } };
    throw new Error(`Unexpected renderer import: ${name}`);
  },
});
const { SoundModule } = rendererExport;
for (const api of [14, 18]) {
  deviceInfo.sdkApiVersion = api;
  const legacyInfo = { usage: 2, rendererFlags: 0, get volumeMode() { throw Error('API 19 only'); } };
  const legacy = new SoundModule(legacyInfo);
  assert.equal('volumeMode' in legacy.rendererInfo, false);
  const player = new SoundPlayer({}, 'test.wav', () => {}, legacyInfo);
  assert.equal('volumeMode' in player.rendererInfo, false);
}
deviceInfo.sdkApiVersion = 19;
const settle = async () => { for (let i = 0; i < 24; i++) await Promise.resolve(); };
const nextPlayer = async (player = new Player()) => { assert.ok(pending.length); pending.shift()(player); await settle(); return player; };
(async () => {
  const opened = [], closed = [], states = [];
  const resources = { getRawFdSync(name) { opened.push(name); return { fd: 10, offset: 0, length: 12 }; }, closeRawFdSync(name) { closed.push(name); } };
  const rendererInfo = { usage: 2, rendererFlags: 0, volumeMode: 1, content: 3 };
  const sound = new SoundPlayer(resources, 'host.wav', state => states.push(state.phase), rendererInfo);
  rendererInfo.usage = 9; rendererInfo.volumeMode = 9; rendererInfo.content = 9;
  for (const invalid of ['http://example.test/a.wav', 'https:///a.wav', 'https://:123/a.wav', 'https://user:pass@example.test/a.wav', 'https://example.test/a b.wav']) {
    sound.prepare(invalid);
    assert.equal(sound.getState().phase, 'REMOTE_FAILED');
  }
  assert.equal(pending.length, 0);
  sound.prepare('https://example.test/old.wav');
  sound.prepare('https://example.test/new.wav');
  const old = await nextPlayer();
  assert.equal(old.released, true);
  assert.equal(sound.getState().phase, 'PREPARING');
  const remote = await nextPlayer();
  assert.equal(remote.audioRendererInfo.usage, 2);
  assert.equal(remote.audioRendererInfo.volumeMode, 1); assert.equal(remote.audioRendererInfo.content, 3);
  assert.equal(sound.getState().phase, 'REMOTE_READY');
  sound.prepare('https://example.test/new.wav');
  assert.equal(pending.length, 0);
  sound.play(); await settle(); sound.play();
  await settle();
  assert.equal(remote.plays, 2);
  assert.deepEqual(remote.seeks, [0, 0]);
  remote.emit('error', new Error('remote playback failed'));
  await settle();
  assert.equal(remote.released, true);
  assert.equal(sound.getState().phase, 'REMOTE_FAILED');
  const local = await nextPlayer();
  assert.equal(local.audioRendererInfo.usage, 2);
  assert.equal(local.audioRendererInfo.volumeMode, 1); assert.equal(local.audioRendererInfo.content, 3);
  assert.equal(local.plays, 1);
  assert.deepEqual(opened, ['host.wav']);
  local.emit('stateChange', 'completed');
  await settle();
  assert.equal(local.released, true);
  assert.deepEqual(closed, ['host.wav']);
  sound.prepare('https://example.test/late.wav');
  const late = new Player();
  const done = sound.release();
  pending.shift()(late);
  await done; await settle();
  assert.equal(late.released, true);
  assert.equal(sound.getState().phase, 'RELEASED');
  assert.equal(timers.size, 0);
  sound.prepare('https://example.test/after-release.wav'); sound.play();
  assert.equal(pending.length, 0);
  // seek 未完成不能起播；后继请求串行等待，release 让旧 seekDone 永久失效。
  class DeferredSeekPlayer extends Player { seek(value) { this.seeks.push(value); } }
  const seeking = new SoundPlayer(resources, 'seek.wav');
  seeking.prepare('https://example.test/seek.wav');
  const deferred = await nextPlayer(new DeferredSeekPlayer());
  seeking.play(); await settle();
  assert.equal(deferred.plays, 0);
  seeking.play(); await settle();
  assert.equal(deferred.seeks.length, 1);
  deferred.emit('seekDone', 0); await settle();
  assert.equal(deferred.plays, 0);
  assert.equal(deferred.seeks.length, 2);
  deferred.emit('seekDone', 0); await settle();
  assert.equal(deferred.plays, 1);
  seeking.play(); await settle();
  const staleSeek = deferred.handlers.get('seekDone');
  await seeking.release();
  staleSeek(0); await settle();
  assert.equal(deferred.plays, 1);
  assert.equal(timers.size, 0);
  assert.equal(states.at(-1), 'RELEASED');
  await sound.release();
  const timeout = new SoundPlayer(resources, 'other.wav');
  timeout.prepare('https://example.test/slow.wav');
  [...timers.values()][0]();
  assert.equal(timeout.getState().phase, 'REMOTE_FAILED');
  assert.equal((await nextPlayer()).released, true);
  await timeout.release();
  assert.equal(timers.size, 0);
  // 本地 prepared 永不回调也要释放播放器与 rawfile；release 等待中的 create 不能泄漏新实例。
  class UnpreparedPlayer extends Player { async prepare() {} }
  const stalled = new SoundPlayer(resources, 'stalled.wav');
  stalled.play(); await settle();
  const stalledPlayer = await nextPlayer(new UnpreparedPlayer());
  assert.equal(stalledPlayer.plays, 0);
  assert.equal(timers.size, 1);
  [...timers.values()][0](); await settle();
  assert.equal(stalledPlayer.released, true);
  assert.equal(closed.at(-1), 'stalled.wav');
  assert.equal(timers.size, 0);
  await stalled.release();
  const creating = new SoundPlayer(resources, 'creating.wav');
  const openedBefore = opened.length;
  creating.play(); await settle();
  const closing = creating.release();
  const createdAfterRelease = await nextPlayer();
  await closing;
  assert.equal(createdAfterRelease.released, true);
  assert.equal(createdAfterRelease.plays, 0);
  assert.equal(opened.length, openedBefore);
  assert.equal(creating.getState().phase, 'RELEASED');
  assert.equal(pending.length, 0);
  // 执行生产 Renderer，销毁与桥 release 都必须屏蔽待创建播放器和旧状态回调。
  const moduleInfo = { usage: 2, rendererFlags: 0, volumeMode: 1 };
  const module = new SoundModule(moduleInfo);
  moduleInfo.volumeMode = 9;
  module.controller = { getUIAbilityContext: () => ({ resourceManager: resources }) };
  const callbacks = [];
  module.call('prepare', '{', value => callbacks.push(value.status));
  assert.deepEqual(callbacks, ['failed']);
  module.call('prepare', JSON.stringify({ url: 'https://example.test/module.wav', rawfile: 'module.wav' }), value => callbacks.push(value.status));
  const modulePlayer = await nextPlayer();
  assert.equal(modulePlayer.audioRendererInfo.volumeMode, 1);
  assert.deepEqual(callbacks, ['failed', 'ready']);
  for (const params of ['42', '[]', 'null', 'true']) {
    module.call('prepare', params, value => callbacks.push(value.status));
    assert.equal(modulePlayer.released, false);
  }
  module.call('unknown', '{"rawfile":"wrong.wav"}', value => callbacks.push(value.status));
  assert.equal(callbacks.filter(value => value === 'failed').length, 6);
  callbacks.splice(2);
  const staleState = modulePlayer.handlers.get('stateChange');
  module.onDestroy(); await settle();
  staleState('prepared');
  module.call('play', '{}', value => callbacks.push(value.status));
  assert.equal(modulePlayer.released, true);
  assert.equal(module.baseDestroyed, true);
  assert.deepEqual(callbacks, ['failed', 'ready']);
  assert.equal(timers.size, 0);
  assert.equal(pending.length, 0);
  const closingModule = new SoundModule();
  closingModule.controller = module.controller;
  closingModule.call('prepare', JSON.stringify({ url: 'https://example.test/closing.wav', rawfile: 'closing.wav' }), value => callbacks.push(value.status));
  closingModule.call('release', null, null);
  assert.equal((await nextPlayer()).released, true);
  closingModule.call('prepare', JSON.stringify({ url: 'https://example.test/reopened.wav', rawfile: 'closing.wav' }), value => callbacks.push(value.status));
  closingModule.onDestroy(); await settle();
  assert.deepEqual(callbacks, ['failed', 'ready']);
  assert.equal(timers.size, 0);
  assert.equal(pending.length, 0);
  // 状态回调可同步关闭/换址，旧 setup 与旧错误回退不能复活。
  let releasing;
  releasing = new SoundPlayer(resources, 'reentrant.wav', state => {
    if (state.phase === 'PREPARING') releasing.release();
  });
  releasing.prepare('https://example.test/release.wav');
  assert.equal(releasing.getState().phase, 'RELEASED');
  assert.equal(pending.length, 0);
  assert.equal(timers.size, 0);
  let replacing;
  replacing = new SoundPlayer(resources, 'reentrant.wav', state => {
    if (state.phase === 'REMOTE_FAILED') replacing.prepare('https://example.test/replacement.wav');
  });
  replacing.prepare('https://example.test/playing.wav');
  const failing = await nextPlayer();
  replacing.play(); await settle();
  const openedBeforeReentry = opened.length;
  failing.emit('error', new Error('playback failed'));
  await settle();
  assert.equal(replacing.getState().phase, 'PREPARING');
  assert.equal(pending.length, 1, 'only the replacement remote may be created, not old local fallback');
  await nextPlayer();
  assert.equal(opened.length, openedBeforeReentry);
  await replacing.release();
  console.log('OHOS behavior: Player URL, replacement, replay, fallback, timeout, terminal release; Renderer destroy, pending create and stale callbacks passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
