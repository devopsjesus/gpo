// Plastic toy noises, made once as 22 kHz mono samples. Each contact is a tiny
// click that sets off a few short-lived resonances, as in a small solid moulding;
// a falling toy is a run of contacts that come quicker and fainter.
(function (root) {
  const RATE = 22050, VARIANTS = 5;

  // modes: [Hz, seconds to die away, strength]. The longer a mode rings, the
  // more hollow the toy sounds.
  const solid = { modes: [[760, 0.011, 0.6], [1430, 0.009, 1], [2350, 0.006, 0.7], [3900, 0.003, 0.4]], click: 0.8, thump: 0.5 };
  const dry = { modes: [[900, 0.004, 0.6], [1700, 0.004, 1], [2800, 0.003, 0.7], [4200, 0.002, 0.4]], click: 1, thump: 0.25 };
  const thud = { modes: [[380, 0.004, 0.8], [950, 0.0035, 1], [2100, 0.0025, 0.4]], click: 0.5, thump: 1 };
  const snap = { modes: [[2600, 0.002, 0.7], [4800, 0.0015, 1], [7000, 0.001, 0.5]], click: 1.8, thump: 0.1 };
  // The voices the player steps through. A `landing` is how a falling toy first
  // hits the ground, where that differs from the rest; an `edge` is laid over
  // every contact, and `level` makes up for what a sharp one costs in loudness.
  const KINDS = {
    solid,
    dry,
    'dry-thud': { ...dry, landing: thud },
    'snap-thud': { ...dry, landing: thud, edge: snap, level: 1.6 },
    thud,
    snap,
    light: { modes: [[1900, 0.006, 1], [3300, 0.0045, 0.7], [5200, 0.0025, 0.4]], click: 0.7, thump: 0.05 },
    brittle: { modes: [[1650, 0.014, 0.8], [2800, 0.012, 1], [4300, 0.008, 0.6], [6100, 0.004, 0.35]], click: 1, thump: 0.15 },
  };

  // contacts: [seconds, loudness]
  const EVENTS = {
    knock: [[0, 1], [0.011, 0.35]], // struck: he and his base tick together
    fall: [[0, 1], [0.014, 0.45], [0.085, 0.55], [0.14, 0.32], [0.175, 0.19], [0.196, 0.11]],
    // A round sliding home down the tube, held back until he has lifted it there.
    drop: [[0.33, 0.3], [0.39, 0.25], [0.44, 0.22], [0.48, 0.2], [0.55, 1]],
  };

  // Swept tones, for the noises that are not made by plastic knocking together.
  // Each gives the seconds it lasts and a loudness at time t.
  const SWEEPS = {
    // The hollow cough of the tube.
    thump: [0.45, (t, noise, phase) => Math.sin(phase(55 + 190 * Math.exp(-t / 0.05))) * Math.exp(-t / 0.11)
      + noise * 0.7 * Math.exp(-t / 0.018)],
    // A round on its way down: a falling whistle that swells as it comes.
    whistle: [0.75, (t, noise, phase) => (Math.sin(phase(1900 - 1500 * t + 30 * Math.sin(70 * t))) + noise * 0.04)
      * Math.min(1, t / 0.5 + 0.15) * Math.min(1, t / 0.03) * Math.min(1, (0.75 - t) / 0.06)],
  };

  function sweep(event, random) {
    const [length, tone] = SWEEPS[event], data = new Float32Array(Math.ceil(length * RATE));
    let angle = 0;
    const phase = (hz) => (angle += (2 * Math.PI * hz) / RATE);
    for (let i = 0; i < data.length; i++) data[i] = tone(i / RATE, random() * 2 - 1, phase);
    return data;
  }

  function contact(data, start, loud, kind, random, heavy) {
    const vary = (spread) => 1 + (random() - 0.5) * spread;
    const pitch = vary(0.18);
    for (const [hz, fade, strength] of kind.modes) {
      const step = (2 * Math.PI * hz * pitch * vary(0.06)) / RATE, amp = loud * strength * vary(0.6);
      const length = Math.min(data.length - start, Math.ceil(fade * 7 * RATE));
      for (let i = 0; i < length; i++) data[start + i] += amp * Math.exp(-i / (fade * RATE)) * Math.sin(step * i);
    }
    let last = 0;
    for (let i = 0; i < 90 && start + i < data.length; i++) {
      const noise = random() * 2 - 1;
      data[start + i] += loud * kind.click * (noise - last) * Math.exp(-i / 18);
      last = noise;
    }
    // The dull note of the ground under a landing.
    if (!heavy) return;
    for (let i = 0; i < 700 && start + i < data.length; i++) {
      data[start + i] += loud * kind.thump * Math.exp(-i / 160) * Math.sin((2 * Math.PI * 170 * pitch * i) / RATE);
    }
  }

  function sample(material, event, random = Math.random) {
    let data;
    if (SWEEPS[event]) data = sweep(event, random);
    else {
      const contacts = EVENTS[event], voice = KINDS[material];
      data = new Float32Array(Math.ceil((contacts[contacts.length - 1][0] + 0.22) * RATE));
      contacts.forEach(([at, loud], n) => {
        const late = n ? (random() - 0.5) * 0.012 : 0;
        // Where a falling toy first hits, or a round reaches the foot of the tube.
        const landing = (event === 'fall' && n === 0) || (event === 'drop' && n === contacts.length - 1);
        const start = Math.round((at + late) * RATE);
        contact(data, start, loud, (landing && voice.landing) || voice, random, landing);
        // The edge is eased on a landing, to let the thud through.
        if (voice.edge) contact(data, start, loud * (landing ? 0.4 : 0.65), voice.edge, random, false);
      });
    }
    const peak = data.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
    return data.map((v) => (v / peak) * 0.9);
  }

  const banks = new WeakMap(); // the samples made for each audio context
  const DEFAULT = 'snap-thud';

  // Plays one of a handful of takes, so that no two falls sound quite alike.
  function play(audio, event, { material = DEFAULT, loud = 1 } = {}) {
    let bank = banks.get(audio);
    if (!bank) banks.set(audio, (bank = {}));
    const takes = bank[`${material} ${event}`] || (bank[`${material} ${event}`] = Array.from({ length: VARIANTS }, () => {
      const data = sample(material, event);
      const buffer = audio.createBuffer(1, data.length, RATE);
      buffer.getChannelData(0).set(data);
      return buffer;
    }));
    const source = audio.createBufferSource(), gain = audio.createGain();
    source.buffer = takes[Math.floor(Math.random() * takes.length)];
    source.playbackRate.value = 0.94 + Math.random() * 0.12;
    // The swept tones have loudnesses of their own, whatever the plastic.
    gain.gain.value = ({ thump: 0.55, whistle: 0.14 }[event] || 0.3 * (KINDS[material].level || 1)) * loud;
    source.connect(gain).connect(audio.destination);
    // Toys struck in the same instant still clatter, not land as one.
    source.start(audio.currentTime + Math.random() * 0.03);
  }

  // ---------- the campaign ----------
  // Recorded radio calls (assets/voices.js) and a bugle, on the same audio.
  const radios = new WeakMap(); // each audio context's takes, and what is talking

  // A WAV from radio.py (a 44 byte header, then 8-bit samples) as a buffer at its
  // own rate: decoded at the context's, the calls would take four times the room.
  function spoken(audio, data) {
    const bytes = atob(data);
    const buffer = audio.createBuffer(1, bytes.length - 44, bytes.charCodeAt(24) | (bytes.charCodeAt(25) << 8));
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = (bytes.charCodeAt(44 + i) - 128) / 128;
    return buffer;
  }

  function radio(audio) {
    let found = radios.get(audio);
    if (found) return found;
    found = { takes: {}, turns: {}, talking: [], until: 0, bugle: null };
    radios.set(audio, found);
    for (const [line, takes] of Object.entries(root.Voices || {})) found.takes[line] = takes.map((data) => spoken(audio, data));
    return found;
  }

  function start(audio, found, buffer, at) {
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    source.start(at);
    found.talking.push(source);
  }

  // Speaks the recorded `lines`, a different take each time, after whatever the
  // radio is saying now. A line with no recording is only written.
  function speak(audio, lines) {
    const found = radio(audio);
    let at = Math.max(audio.currentTime, found.until);
    for (const line of lines) {
      found.turns[line] = (found.turns[line] || 0) + 1;
      const takes = found.takes[line], buffer = takes?.[found.turns[line] % takes.length];
      if (!buffer) continue;
      start(audio, found, buffer, at);
      at += buffer.duration + 0.15;
    }
    found.until = at;
  }

  const busy = (audio) => radio(audio).until > audio.currentTime;

  // Cuts the radio off.
  function quiet(audio) {
    const found = radio(audio);
    found.talking.splice(0).forEach((source) => source.stop());
    found.until = 0;
  }

  // A bugle call of our own on the bugle's own notes.
  function bugle() {
    const G = 392, C = 523.25, E = 659.25, HIGH = 784, SHORT = 0.11;
    const notes = [[G, SHORT], [G, SHORT], [C, 0.3], [G, SHORT], [C, SHORT], [E, 0.3], [C, SHORT], [E, SHORT], [HIGH, 0.95]];
    const GAP = 0.028; // tongued apart
    const data = new Float32Array(Math.ceil(notes.reduce((n, [, long]) => n + long + GAP, 0) * RATE));
    let from = 0, noise = 1, peak = 0;
    for (const [pitch, long] of notes) {
      // A brass bell rings loudest near 1.3 kHz, whatever the note.
      const partials = [];
      for (let h = 1; h * pitch < 6000; h++) {
        partials.push([h, (0.18 + 1 / (1 + ((h * pitch - 1300) / 800) ** 2)) / Math.sqrt(h), 0.006 + h * 0.0035]);
      }
      const n = Math.floor(long * RATE), held = long > 0.5;
      let phase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / RATE, waver = held && t > 0.25 ? 0.007 * Math.sin(2 * Math.PI * 5.5 * t) : 0;
        phase += (2 * Math.PI * pitch * (1 - 0.045 * Math.exp(-t / 0.016) + waver)) / RATE; // the lip finds the note
        let v = 0;
        for (const [h, loud, rise] of partials) v += loud * Math.min(1, t / rise) * Math.sin(phase * h);
        noise = (noise * 16807) % 2147483647;
        v += (noise / 2147483647 - 0.5) * 0.9 * Math.exp(-t / 0.012); // breath
        const swell = 1 + (held ? 0.25 * Math.min(1, t / 0.5) : 0.2 * Math.exp(-t / 0.04));
        const out = Math.tanh(v * 0.75) * swell * Math.min(1, t / 0.006, (long - t) / (held ? 0.14 : 0.025));
        data[from + i] = out;
        peak = Math.max(peak, Math.abs(out));
      }
      from += n + Math.floor(GAP * RATE);
    }
    for (let i = 0; i < data.length; i++) data[i] *= 0.5 / peak;
    return data;
  }

  // Sounds the bugle, cutting off the radio, which waits for it. Returns its
  // length in seconds; with no `audio`, the length alone.
  let call = null;
  function fanfare(audio) {
    call = call || bugle();
    const length = call.length / RATE;
    if (!audio) return length;
    quiet(audio);
    const found = radio(audio);
    if (!found.bugle) {
      found.bugle = audio.createBuffer(1, call.length, RATE);
      found.bugle.getChannelData(0).set(call);
    }
    start(audio, found, found.bugle, audio.currentTime);
    found.until = audio.currentTime + length;
    return length;
  }

  root.ToySounds = { RATE, DEFAULT, materials: Object.keys(KINDS), sample, play, load: radio, speak, busy, quiet, fanfare };
})(typeof window !== 'undefined' ? window : globalThis);
