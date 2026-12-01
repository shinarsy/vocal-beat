// Core Audio State
let audioCtx = null;
let mediaRecorder = null;
let recordedChunks = [];
let vocalBuffer = null;
let accompanimentBuffer = null;
let activeSources = [];
let isRecording = false;
let recordStartTime = 0;
let timerInterval = null;
let metronomeInterval = null;
let selectedGenre = 'pop';
let variationSeed = 1;

// DOM Elements
const btnRecord = document.getElementById('btn-record');
const audioUpload = document.getElementById('audio-upload');
const recordTimer = document.getElementById('record-timer');
const visualizer = document.getElementById('visualizer');
const canvasCtx = visualizer.getContext('2d');
const toggleMetronome = document.getElementById('toggle-metronome');
const detectedInfo = document.getElementById('detected-info');

const genreCards = document.querySelectorAll('.genre-card');
const bpmSlider = document.getElementById('bpm-slider');
const bpmVal = document.getElementById('bpm-val');
const keySelect = document.getElementById('key-select');

const btnGenerate = document.getElementById('btn-generate');
const btnVariation = document.getElementById('btn-variation');
const btnPlay = document.getElementById('btn-play');
const btnStop = document.getElementById('btn-stop');
const btnExport = document.getElementById('btn-export');
const statusMsg = document.getElementById('status-msg');

const vocalVolSlider = document.getElementById('vocal-vol');
const musicVolSlider = document.getElementById('music-vol');
const vocalVolVal = document.getElementById('vocal-vol-val');
const musicVolVal = document.getElementById('music-vol-val');

function ensureAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

// Genre Selection
genreCards.forEach(card => {
  card.addEventListener('click', () => {
    genreCards.forEach(c => c.classList.remove('active'));
    card.classList.add('active');
    selectedGenre = card.dataset.genre;
    if (vocalBuffer) {
      statusMsg.textContent = `Genre diubah ke ${selectedGenre.toUpperCase()}. Klik Generate Musik.`;
    }
  });
});

// Slider UI Updates
bpmSlider.addEventListener('input', () => {
  bpmVal.textContent = `${bpmSlider.value} BPM`;
});
vocalVolSlider.addEventListener('input', () => {
  vocalVolVal.textContent = `${Math.round(vocalVolSlider.value * 100)}%`;
});
musicVolSlider.addEventListener('input', () => {
  musicVolVal.textContent = `${Math.round(musicVolSlider.value * 100)}%`;
});

// Metronome Click
function playClick(high = false) {
  ensureAudioContext();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.frequency.value = high ? 1000 : 750;
  gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.05);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + 0.05);
}

// Record Vocal via Microphone
btnRecord.addEventListener('click', async () => {
  ensureAudioContext();

  if (!isRecording) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordedChunks = [];
      mediaRecorder = new MediaRecorder(stream);

      // Visualizer setup
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      drawWaveform(analyser);

      mediaRecorder.ondataavailable = e => {
        if (e.data.size > 0) recordedChunks.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(recordedChunks, { type: 'audio/webm' });
        const arrayBuffer = await blob.arrayBuffer();
        vocalBuffer = await audioCtx.decodeAudioData(arrayBuffer);
        onVocalReady();
      };

      mediaRecorder.start();
      isRecording = true;
      btnRecord.classList.add('recording');
      btnRecord.innerHTML = '⏹️ Selesai Rekam';
      statusMsg.textContent = 'Sedang merekam nyanyianmu...';

      recordStartTime = Date.now();
      timerInterval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordStartTime) / 1000);
        const mins = String(Math.floor(elapsed / 60)).padStart(2, '0');
        const secs = String(elapsed % 60).padStart(2, '0');
        recordTimer.textContent = `${mins}:${secs}`;
      }, 250);

      if (toggleMetronome.checked) {
        let beat = 0;
        const beatMs = (60 / Number(bpmSlider.value)) * 1000;
        playClick(true);
        metronomeInterval = setInterval(() => {
          beat = (beat + 1) % 4;
          playClick(beat === 0);
        }, beatMs);
      }
    } catch (err) {
      alert('Izin mikrofon ditolak atau tidak tersedia di perangkat ini.');
    }
  } else {
    mediaRecorder.stop();
    isRecording = false;
    clearInterval(timerInterval);
    clearInterval(metronomeInterval);
    btnRecord.classList.remove('recording');
    btnRecord.innerHTML = '<span class="dot"></span> Rekam Ulang';
  }
});

// Upload Existing Vocal File
audioUpload.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  ensureAudioContext();
  statusMsg.textContent = 'Memproses file audio vokal...';
  const arrayBuffer = await file.arrayBuffer();
  vocalBuffer = await audioCtx.decodeAudioData(arrayBuffer);
  recordTimer.textContent = `${vocalBuffer.duration.toFixed(1)} dtk`;
  onVocalReady();
});

// Waveform Drawing
function drawWaveform(analyser) {
  const bufferLength = analyser.frequencyBinCount;
  const dataArray = new Uint8Array(bufferLength);

  function render() {
    if (!isRecording) return;
    requestAnimationFrame(render);
    analyser.getByteTimeDomainData(dataArray);

    canvasCtx.fillStyle = '#090d16';
    canvasCtx.fillRect(0, 0, visualizer.width, visualizer.height);
    canvasCtx.lineWidth = 2;
    canvasCtx.strokeStyle = '#10b981';
    canvasCtx.beginPath();

    const sliceWidth = visualizer.width / bufferLength;
    let x = 0;
    for (let i = 0; i < bufferLength; i++) {
      const v = dataArray[i] / 128.0;
      const y = (v * visualizer.height) / 2;
      if (i === 0) canvasCtx.moveTo(x, y);
      else canvasCtx.lineTo(x, y);
      x += sliceWidth;
    }
    canvasCtx.lineTo(visualizer.width, visualizer.height / 2);
    canvasCtx.stroke();
  }
  render();
}

// Analyze Vocal Cadence / Onsets to Estimate Tempo & Rhythm
function analyzeVocalCadence(buffer) {
  const data = buffer.getChannelData(0);
  const sampleRate = buffer.sampleRate;
  const windowSize = Math.floor(sampleRate * 0.05); // 50ms windows
  const energies = [];

  for (let i = 0; i < data.length; i += windowSize) {
    let sum = 0;
    for (let j = 0; j < windowSize && i + j < data.length; j++) {
      sum += data[i + j] * data[i + j];
    }
    energies.push(Math.sqrt(sum / windowSize));
  }

  // Detect syllable/lyric peaks
  const avgEnergy = energies.reduce((a, b) => a + b, 0) / energies.length;
  const threshold = avgEnergy * 1.45;
  const peakTimes = [];

  for (let i = 1; i < energies.length - 1; i++) {
    if (energies[i] > threshold && energies[i] > energies[i - 1] && energies[i] >= energies[i + 1]) {
      const timeSec = (i * windowSize) / sampleRate;
      if (peakTimes.length === 0 || timeSec - peakTimes[peakTimes.length - 1] > 0.22) {
        peakTimes.push(timeSec);
      }
    }
  }

  // Estimate BPM from intervals between vocal peaks
  let estimatedBpm = 110;
  if (peakTimes.length > 3) {
    const intervals = [];
    for (let i = 1; i < peakTimes.length; i++) {
      const diff = peakTimes[i] - peakTimes[i - 1];
      if (diff >= 0.25 && diff <= 1.2) intervals.push(diff);
    }
    if (intervals.length > 0) {
      intervals.sort((a, b) => a - b);
      const medianInterval = intervals[Math.floor(intervals.length / 2)];
      let rawBpm = Math.round(60 / medianInterval);
      while (rawBpm < 75) rawBpm *= 2;
      while (rawBpm > 155) rawBpm = Math.round(rawBpm / 2);
      estimatedBpm = rawBpm;
    }
  }

  return { estimatedBpm, peakTimes };
}

function onVocalReady() {
  const analysis = analyzeVocalCadence(vocalBuffer);
  bpmSlider.value = analysis.estimatedBpm;
  bpmVal.textContent = `${analysis.estimatedBpm} BPM`;
  detectedInfo.textContent = `Ritme terdeteksi: ~${analysis.estimatedBpm} BPM (${analysis.peakTimes.length} aksen syair)`;

  btnGenerate.disabled = false;
  btnVariation.disabled = false;
  statusMsg.textContent = 'Vokal siap! Pilih genre lalu tekan "Generate Musik".';
}

// Synthesize Genre Accompaniment Matched to Vocal Duration & Rhythm
async function generateAccompaniment() {
  if (!vocalBuffer) return;
  ensureAudioContext();
  stopPlayback();

  statusMsg.textContent = 'Menyusun aransemen musik sesuai irama vokal...';

  const duration = vocalBuffer.duration + 1.0;
  const sampleRate = audioCtx.sampleRate;
  const offlineCtx = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);

  const bpm = Number(bpmSlider.value);
  const rootFreq = Number(keySelect.value);
  const stepTime = 60 / bpm / 4; // 16th note step
  const totalSteps = Math.floor(duration / stepTime);

  const { peakTimes } = analyzeVocalCadence(vocalBuffer);

  // Chord progressions (scale degrees in semitones)
  const progressions = {
    pop: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]],
    edm: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]],
    koplo: [[0, 3, 7], [0, 3, 7], [5, 8, 12], [7, 11, 14]],
    gamelan: [[0, 2, 5, 7], [5, 7, 10, 12], [7, 10, 12, 14], [0, 2, 7, 12]], // Pelog/Slendro feel
    hiphop: [[0, 3, 7], [0, 3, 7], [8, 12, 15], [7, 10, 14]],
    lofi: [[0, 4, 7, 11], [9, 12, 16, 19], [2, 5, 9, 12], [7, 11, 14, 17]]
  };

  const prog = progressions[selectedGenre] || progressions.pop;

  for (let step = 0; step < totalSteps; step++) {
    const time = step * stepTime;
    const bar = Math.floor(step / 16);
    const stepInBar = step % 16;
    const chord = prog[(bar + variationSeed) % prog.length];

    // Check if user is actively singing near this step to boost groove energy
    const isVocalAccent = peakTimes.some(pt => Math.abs(pt - time) < stepTime * 1.2);

    // 1. DRUMS / PERCUSSION BY GENRE
    if (selectedGenre === 'pop' || selectedGenre === 'edm') {
      if (stepInBar % 4 === 0) triggerKick(offlineCtx, time, selectedGenre === 'edm' ? 1.0 : 0.85);
      if (stepInBar === 4 || stepInBar === 12) triggerSnare(offlineCtx, time, 0.6);
      if (stepInBar % 2 === 0 || (selectedGenre === 'edm' && stepInBar % 2 === 1)) {
        triggerHiHat(offlineCtx, time, isVocalAccent ? 0.25 : 0.14);
      }
    } else if (selectedGenre === 'koplo') {
      // Iconic Ketipung / Kendang Dangdut syncopation
      if (stepInBar === 0 || stepInBar === 6 || stepInBar === 8 || stepInBar === 14) {
        triggerKick(offlineCtx, time, 0.95); // "Dung"
      }
      if (stepInBar === 3 || stepInBar === 7 || stepInBar === 11 || stepInBar === 15) {
        triggerKendangTak(offlineCtx, time, 0.7); // "Tak"
      }
      if (stepInBar % 2 === 0) triggerHiHat(offlineCtx, time, 0.15);
    } else if (selectedGenre === 'gamelan') {
      // Gong on bar start + metallic bonang/saron pattern
      if (stepInBar === 0 && bar % 2 === 0) triggerKick(offlineCtx, time, 1.0, 55);
      if (stepInBar % 2 === 0 || isVocalAccent) {
        const noteSemitone = chord[(step + variationSeed) % chord.length];
        const freq = rootFreq * Math.pow(2, noteSemitone / 12) * 2;
        triggerGamelanBell(offlineCtx, time, freq, isVocalAccent ? 0.28 : 0.16);
      }
    } else if (selectedGenre === 'hiphop') {
      if (stepInBar === 0 || stepInBar === 7 || stepInBar === 10) triggerKick(offlineCtx, time, 1.0, 48);
      if (stepInBar === 4 || stepInBar === 12) triggerSnare(offlineCtx, time, 0.65);
      if (stepInBar % 2 === 0 || (isVocalAccent && step % 2 === 1)) triggerHiHat(offlineCtx, time, 0.2);
    } else if (selectedGenre === 'lofi') {
      if (stepInBar === 0 || stepInBar === 10) triggerKick(offlineCtx, time, 0.7, 65);
      if (stepInBar === 4 || stepInBar === 12) triggerSnare(offlineCtx, time, 0.4);
      if (stepInBar % 4 === 2) triggerHiHat(offlineCtx, time, 0.1);
    }

    // 2. BASSLINE (Follows root note + vocal phrasing)
    if (stepInBar === 0 || stepInBar === 8 || (isVocalAccent && stepInBar % 2 === 0)) {
      const bassFreq = (rootFreq / 2) * Math.pow(2, chord[0] / 12);
      triggerBass(offlineCtx, time, bassFreq, stepTime * 2.5);
    }

    // 3. CHORD / MELODIC PAD
    if (stepInBar === 0 || (selectedGenre === 'koplo' && stepInBar === 8)) {
      chord.forEach(semi => {
        const freq = rootFreq * Math.pow(2, semi / 12);
        triggerPadChord(offlineCtx, time, freq, stepTime * 14, selectedGenre);
      });
    }
  }

  accompanimentBuffer = await offlineCtx.startRendering();
  btnPlay.disabled = false;
  btnStop.disabled = false;
  btnExport.disabled = false;
  statusMsg.textContent = `Musik (${selectedGenre.toUpperCase()} - ${bpm} BPM) siap diputar!`;
}

// --- Synthesizers ---
function triggerKick(ctx, time, gainVal = 0.9, startFreq = 130) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.setValueAtTime(startFreq, time);
  osc.frequency.exponentialRampToValueAtTime(38, time + 0.14);
  gain.gain.setValueAtTime(gainVal, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.28);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(time);
  osc.stop(time + 0.29);
}

function triggerKendangTak(ctx, time, gainVal = 0.65) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(420, time);
  osc.frequency.exponentialRampToValueAtTime(190, time + 0.08);
  gain.gain.setValueAtTime(gainVal, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(time);
  osc.stop(time + 0.11);
}

function triggerSnare(ctx, time, gainVal = 0.5) {
  const bufferSize = ctx.sampleRate * 0.15;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 900;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainVal, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(time);
}

function triggerHiHat(ctx, time, gainVal = 0.15) {
  const bufferSize = ctx.sampleRate * 0.05;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 6000;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainVal, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(time);
}

function triggerBass(ctx, time, freq, dur) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, time);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 320;

  gain.gain.setValueAtTime(0.35, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  osc.start(time);
  osc.stop(time + dur + 0.02);
}

function triggerPadChord(ctx, time, freq, dur, genre) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = genre === 'edm' ? 'sawtooth' : 'triangle';
  osc.frequency.setValueAtTime(freq, time);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = genre === 'lofi' ? 950 : 2200;

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(0.09, time + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  osc.start(time);
  osc.stop(time + dur + 0.05);
}

function triggerGamelanBell(ctx, time, freq, gainVal = 0.2) {
  const osc = ctx.createOscillator();
  const overtone = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, time);
  overtone.type = 'sine';
  overtone.frequency.setValueAtTime(freq * 2.75, time); // Metallic harmonic

  gain.gain.setValueAtTime(gainVal, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.45);

  osc.connect(gain);
  overtone.connect(gain);
  gain.connect(ctx.destination);
  osc.start(time);
  overtone.start(time);
  osc.stop(time + 0.46);
  overtone.stop(time + 0.46);
}

// Generate & Variation Buttons
btnGenerate.addEventListener('click', generateAccompaniment);
btnVariation.addEventListener('click', () => {
  variationSeed += 1;
  generateAccompaniment();
});

// Synchronized Playback
function stopPlayback() {
  activeSources.forEach(src => {
    try { src.stop(); } catch (_) {}
  });
  activeSources = [];
}

btnPlay.addEventListener('click', () => {
  if (!vocalBuffer || !accompanimentBuffer) return;
  ensureAudioContext();
  stopPlayback();

  const vocalSrc = audioCtx.createBufferSource();
  vocalSrc.buffer = vocalBuffer;
  const vocalGain = audioCtx.createGain();
  vocalGain.gain.value = Number(vocalVolSlider.value);
  vocalSrc.connect(vocalGain);
  vocalGain.connect(audioCtx.destination);

  const musicSrc = audioCtx.createBufferSource();
  musicSrc.buffer = accompanimentBuffer;
  const musicGain = audioCtx.createGain();
  musicGain.gain.value = Number(musicVolSlider.value);
  musicSrc.connect(musicGain);
  musicGain.connect(audioCtx.destination);

  const startAt = audioCtx.currentTime + 0.05;
  vocalSrc.start(startAt);
  musicSrc.start(startAt);
  activeSources = [vocalSrc, musicSrc];
  statusMsg.textContent = 'Memutar vokal + musik pengiring...';
});

btnStop.addEventListener('click', () => {
  stopPlayback();
  statusMsg.textContent = 'Pemutaran dihentikan.';
});

// Export Combined Mix to WAV
btnExport.addEventListener('click', async () => {
  if (!vocalBuffer || !accompanimentBuffer) return;
  statusMsg.textContent = 'Merender file WAV...';

  const duration = Math.max(vocalBuffer.duration, accompanimentBuffer.duration);
  const sampleRate = audioCtx.sampleRate;
  const mixCtx = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);

  const vSrc = mixCtx.createBufferSource();
  vSrc.buffer = vocalBuffer;
  const vGain = mixCtx.createGain();
  vGain.gain.value = Number(vocalVolSlider.value);
  vSrc.connect(vGain);
  vGain.connect(mixCtx.destination);

  const mSrc = mixCtx.createBufferSource();
  mSrc.buffer = accompanimentBuffer;
  const mGain = mixCtx.createGain();
  mGain.gain.value = Number(musicVolSlider.value);
  mSrc.connect(mGain);
  mGain.connect(mixCtx.destination);

  vSrc.start(0);
  mSrc.start(0);

  const rendered = await mixCtx.startRendering();
  const wavBlob = audioBufferToWav(rendered);
  const url = URL.createObjectURL(wavBlob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `VocalBeat-${selectedGenre}-${bpmSlider.value}bpm.wav`;
  a.click();
  statusMsg.textContent = 'File WAV berhasil diunduh!';
});

// Convert AudioBuffer to WAV Blob
function audioBufferToWav(buffer) {
  const numOfChan = buffer.numberOfChannels;
  const length = buffer.length * numOfChan * 2 + 44;
  const out = new ArrayBuffer(length);
  const view = new DataView(out);
  const channels = [];
  let pos = 0;

  const setUint16 = data => { view.setUint16(pos, data, true); pos += 2; };
  const setUint32 = data => { view.setUint32(pos, data, true); pos += 4; };

  setUint32(0x46464952); // "RIFF"
  setUint32(length - 8);
  setUint32(0x45564157); // "WAVE"
  setUint32(0x20746d66); // "fmt "
  setUint32(16);
  setUint16(1);
  setUint16(numOfChan);
  setUint32(buffer.sampleRate);
  setUint32(buffer.sampleRate * 2 * numOfChan);
  setUint16(numOfChan * 2);
  setUint16(16);
  setUint32(0x61746164); // "data"
  setUint32(length - pos - 4);

  for (let i = 0; i < numOfChan; i++) channels.push(buffer.getChannelData(i));

  let offset = 0;
  while (pos < length) {
    for (let i = 0; i < numOfChan; i++) {
      let sample = Math.max(-1, Math.min(1, channels[i][offset]));
      sample = sample < 0 ? sample * 0x8000 : sample * 0x7FFF;
      view.setInt16(pos, sample, true);
      pos += 2;
    }
    offset++;
  }
  return new Blob([out], { type: 'audio/wav' });
}
