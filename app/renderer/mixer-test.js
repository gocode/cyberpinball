// Essai du Mixeur des sorties (Réglages > Son) : sons de démonstration générés par oscillateur (aucun
// fichier), joués chacun sur sa sortie Windows, avec son propre gain réglable en direct.
//
// Commandes (processus principal, mixeur-sorties-menu.ts) :
//   { kind: 'stop' }
//   { kind: 'listen', outputs: [piste] }       : trois bips sur la seule sortie ;
//   { kind: 'live', outputs: [piste, ...] }    : démo mixte en boucle (bruits mécaniques sur le plateau ;
//                                                musique, voix et PuP sur le fronton) ;
//   { kind: 'gain', gains: { <key>: 0..1 } }   : nouveau calage, appliqué sans couper le son.
// piste : { key, friendlyName, channels?: [gauche, droite], role: 'mech' | 'back', gain }
// Les voix et le PuP sont des équivalents synthétiques : ils servent à juger des niveaux relatifs.

(() => {
  'use strict';
  const USB_IDS = / \([0-9a-f]{4}:[0-9a-f]{4}\)$/i;
  const withoutIds = (name) => name.replace(USB_IDS, '').replace(/\(\d+- /, '(');

  let run; // { id, tracks: Map<key, { ctx, master, timer }> }
  let sequence = 0;

  function stop() {
    if (!run) return;
    for (const t of run.tracks.values()) {
      clearInterval(t.timer);
      t.ctx.close().catch(() => {});
    }
    run = undefined;
  }

  async function sinkFor(name) {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.find((d) => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications' && (d.label === name || withoutIds(d.label) === withoutIds(name)));
  }

  // ---- Sons -------------------------------------------------------------------------------------

  const noise = (ctx, seconds) => {
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  };

  function env(ctx, dest, at, attack, length, level) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + attack);
    g.gain.exponentialRampToValueAtTime(0.001, at + length);
    g.connect(dest);
    return g;
  }

  function tone(ctx, dest, at, freq, length, type, level) {
    const g = env(ctx, dest, at, 0.01, length, level);
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.connect(g);
    o.start(at);
    o.stop(at + length + 0.02);
  }

  /** Coup de flipper : claquement du solénoïde et choc grave. */
  function flipper(ctx, dest, at) {
    const click = ctx.createBufferSource();
    click.buffer = noise(ctx, 0.05);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 2400;
    click.connect(band).connect(env(ctx, dest, at, 0.002, 0.05, 0.5));
    click.start(at);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(140, at);
    o.frequency.exponentialRampToValueAtTime(55, at + 0.12);
    o.connect(env(ctx, dest, at, 0.004, 0.14, 0.7));
    o.start(at);
    o.stop(at + 0.16);
  }

  /** Bumper : un « tchac » métallique. */
  function bumper(ctx, dest, at) {
    tone(ctx, dest, at, 1500, 0.08, 'square', 0.12);
    tone(ctx, dest, at + 0.02, 900, 0.1, 'triangle', 0.2);
    flipper(ctx, dest, at + 0.01);
  }

  /** Bille qui roule : bruit filtré qui passe. */
  function roll(ctx, dest, at) {
    const src = ctx.createBufferSource();
    src.buffer = noise(ctx, 0.9);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(300, at);
    lp.frequency.linearRampToValueAtTime(900, at + 0.45);
    lp.frequency.linearRampToValueAtTime(300, at + 0.9);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.3, at + 0.4);
    g.gain.linearRampToValueAtTime(0, at + 0.9);
    src.connect(lp).connect(g).connect(dest);
    src.start(at);
  }

  const SCALE = [220, 261.63, 329.63, 392, 329.63, 261.63, 196, 246.94];
  /** Musique : une phrase de huit notes, nappe et arpège. */
  function music(ctx, dest, at) {
    SCALE.forEach((f, i) => {
      tone(ctx, dest, at + i * 0.28, f, 0.5, 'triangle', 0.16);
      if (i % 4 === 0) tone(ctx, dest, at + i * 0.28, f / 2, 1.1, 'sine', 0.14);
    });
  }

  /** Voix : une dent de scie à 110 Hz passée dans des formants qui bougent (un « ré-di »). */
  function voice(ctx, dest, at) {
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(118, at);
    o.frequency.linearRampToValueAtTime(96, at + 0.9);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, at);
    out.gain.linearRampToValueAtTime(0.5, at + 0.05);
    out.gain.setValueAtTime(0.5, at + 0.8);
    out.gain.linearRampToValueAtTime(0, at + 0.95);
    out.connect(dest);
    for (const [from, to, q] of [[700, 300, 8], [1200, 2300, 10]]) {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = q;
      f.frequency.setValueAtTime(from, at);
      f.frequency.linearRampToValueAtTime(to, at + 0.45);
      f.frequency.linearRampToValueAtTime(from, at + 0.9);
      o.connect(f).connect(out);
    }
    o.start(at);
    o.stop(at + 1);
  }

  /** PuP : une montée d'étincelles aiguës, comme un habillage d'écran. */
  function pup(ctx, dest, at) {
    for (let i = 0; i < 7; i++) tone(ctx, dest, at + i * 0.07, 1200 + i * 260, 0.18, 'sine', 0.13);
  }

  /** Une mesure de démonstration : { length: secondes, play(at) }. */
  function pattern(ctx, dest, role) {
    if (role === 'mech') {
      return (at) => {
        flipper(ctx, dest, at);
        flipper(ctx, dest, at + 0.5);
        bumper(ctx, dest, at + 1.1);
        bumper(ctx, dest, at + 1.3);
        roll(ctx, dest, at + 1.8);
        flipper(ctx, dest, at + 2.9);
        return 3.6;
      };
    }
    return (at) => {
      music(ctx, dest, at);
      voice(ctx, dest, at + 0.5);
      pup(ctx, dest, at + 1.9);
      return 2.5;
    };
  }

  // ---- Pistes -----------------------------------------------------------------------------------

  async function openTrack(track, report) {
    const sink = await sinkFor(track.friendlyName);
    if (!sink) {
      report({ ok: false, key: track.key, reason: 'not-found' });
      return undefined;
    }
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    try {
      await ctx.setSinkId(sink.deviceId);
      await ctx.resume();
    } catch (err) {
      ctx.close().catch(() => {});
      report({ ok: false, key: track.key, reason: 'sink', detail: String(err) });
      return undefined;
    }
    const master = ctx.createGain();
    master.gain.value = Math.max(0, Math.min(1, track.gain));
    let out = master;
    if (track.channels && track.channels.length === 2) {
      // Paire de haut-parleurs d'une carte multicanal : chaque canal tel quel, sans remixage.
      const max = ctx.destination.maxChannelCount;
      if (Math.max(...track.channels) >= max) {
        ctx.close().catch(() => {});
        report({ ok: false, key: track.key, reason: 'channels' });
        return undefined;
      }
      ctx.destination.channelCount = max;
      ctx.destination.channelCountMode = 'explicit';
      ctx.destination.channelInterpretation = 'discrete';
      const merger = ctx.createChannelMerger(max);
      merger.connect(ctx.destination);
      master.connect(merger, 0, track.channels[0]);
      master.connect(merger, 0, track.channels[1]);
    } else {
      master.connect(ctx.destination);
    }
    return { ctx, master, out, timer: undefined };
  }

  async function start(command, report) {
    const mine = ++sequence;
    stop();
    const tracks = new Map();
    const current = { id: mine, tracks };
    run = current;
    let failed = false;
    for (const track of command.outputs) {
      let opened;
      try {
        opened = await openTrack(track, (r) => {
          failed = true;
          report(r);
        });
      } catch (err) {
        failed = true;
        report({ ok: false, key: track.key, reason: 'error', detail: String(err) });
      }
      if (mine !== sequence) {
        opened?.ctx.close().catch(() => {});
        return;
      }
      if (!opened) continue;
      tracks.set(track.key, opened);
      if (command.kind === 'listen') {
        for (let i = 0; i < 3; i++) tone(opened.ctx, opened.out, opened.ctx.currentTime + 0.05 + i * 0.27, 880, 0.16, 'triangle', 0.3);
      } else {
        const play = pattern(opened.ctx, opened.out, track.role);
        const burst = () => play(opened.ctx.currentTime + 0.05);
        const length = burst();
        opened.timer = setInterval(burst, length * 1000);
      }
    }
    if (!failed) report({ ok: true });
  }

  window.cyber?.onMixerTest?.((command) => {
    const report = (status) => window.cyber.mixerTestStatus?.(status);
    if (command.kind === 'stop') {
      sequence++;
      stop();
      return;
    }
    if (command.kind === 'gain') {
      for (const [key, gain] of Object.entries(command.gains || {})) {
        const t = run?.tracks.get(key);
        if (t) t.master.gain.setTargetAtTime(Math.max(0, Math.min(1, gain)), t.ctx.currentTime, 0.03);
      }
      return;
    }
    start(command, report).catch((err) => report({ ok: false, reason: 'error', detail: String(err) }));
  });
})();
