/*
 * Tiny WebAudio player for content that carries `disc: { bpm, wave, notes }` (semitones from A4, null = rest).
 * ETT.music.toggle(id) plays the def's tune on a loop / stops it. Browser only.
 */
(function () {
  const M = (ETT.music = { playing: null, volume: 0.06 });
  let ctx = null, timer = null, step = 0;
  function note(freq, start, len, wave) {
    const o = ctx.createOscillator(), v = ctx.createGain();
    o.type = wave; o.frequency.value = freq;
    v.gain.setValueAtTime(M.volume, start);
    v.gain.exponentialRampToValueAtTime(0.0001, start + len * 0.95);
    o.connect(v).connect(ctx.destination);
    o.start(start); o.stop(start + len);
  }
  M.stop = function () { clearInterval(timer); timer = null; M.playing = null; };
  M.play = function (id) {
    const disc = (ETT.def(id) || {}).disc;
    if (!disc) return;
    M.stop();
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume();
    const len = 60 / disc.bpm / 2; // eighth notes
    step = 0; M.playing = id;
    const tickNote = () => {
      const n = disc.notes[step++ % disc.notes.length];
      if (n != null) note(440 * Math.pow(2, n / 12), ctx.currentTime + 0.01, len, disc.wave || 'square');
    };
    tickNote();
    timer = setInterval(tickNote, len * 1000);
  };
  M.toggle = (id) => (M.playing === id ? M.stop() : M.play(id));
})();
