import wish from './music/we-wish-you-a-merry-christmas.m4a?url&no-inline';
import deck from './music/deck-the-halls.m4a?url&no-inline';
import swing from './music/jingle-bells-swing.m4a?url&no-inline';

const musicSources: Record<string, string> = { wish, deck, swing };

export function setupSettings() {
  const details = document.querySelector<HTMLDetailsElement>('.settings')!;
  const summary = details.querySelector<HTMLElement>('summary')!;
  const speed = document.querySelector<HTMLInputElement>('#speed')!;
  const speedValue = document.querySelector<HTMLOutputElement>('#speed-value')!;
  const music = document.querySelector<HTMLAudioElement>('#music')!;
  const startButton = document.querySelector<HTMLButtonElement>('#start-music')!;
  const playButton = document.querySelector<HTMLButtonElement>('#play-music')!;
  const upload = document.querySelector<HTMLButtonElement>('#open-audio')!;
  const fileInput = document.querySelector<HTMLInputElement>('#audio-file')!;
  const tracks = document.querySelector<HTMLSelectElement>('#music-track')!;
  const musicRow = document.querySelector<HTMLElement>('.music-row')!;
  const fileName = document.querySelector<HTMLElement>('#track-title')!;
  const status = document.querySelector<HTMLElement>('#music-status')!;

  let objectUrl: string | undefined;
  let autoplayPending = true;
  const marks = details.querySelector('.speed-marks')!;
  for (let value = Number(speed.min); value <= Number(speed.max); value += Number(speed.step)) {
    marks.append(document.createElement('span'));
  }
  details.hidden = false;
  speed.addEventListener('input', () => {
    speedValue.value = `${speed.value}×`;
    speed.setAttribute('aria-valuetext', speedValue.value);
  });
  document.addEventListener('click', event => {
    if (details.open && event.target instanceof Node && !details.contains(event.target)) details.open = false;
    retryAutoplay(event);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && details.open) {
      details.open = false;
      summary.focus();
    } else if (event.key !== 'Escape') {
      retryAutoplay(event);
    }
  });

  // A drag or pinch can end without a click. Retry within the activation event.
  document.addEventListener('pointerup', retryAutoplay);
  function setSource(src: string) {
    music.src = src;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = undefined;
    fileName.hidden = true;
    status.textContent = '';
  }

  function syncPlayback() {
    playButton.textContent = music.paused ? '播放音乐' : '暂停音乐';
  }

  function showAudioError() {
    autoplayPending = false;
    startButton.hidden = true;
    status.textContent = '无法播放这段音频，请试试 MP3、M4A 或 WAV 文件。';
    syncPlayback();
  }

  function play() {
    if (!music.getAttribute('src')) setSource(musicSources[tracks.value]);
    const source = music.src;
    status.textContent = '';
    music.play().catch((error: DOMException) => {
      if (music.src !== source || error.name === 'AbortError') return;
      if (error.name === 'NotAllowedError') {
        if (autoplayPending) startButton.hidden = false;
        status.textContent = '点击「播放音乐」开始播放。';
        syncPlayback();
      } else {
        showAudioError();
      }
    });
  }

  function tryAutoplay() {
    if (autoplayPending && music.paused) play();
  }

  function retryAutoplay(event: Event) {
    if (!event.isTrusted || !(event.target instanceof Node)) return;
    if (musicRow.contains(event.target) || startButton.contains(event.target)) return;
    tryAutoplay();
  }

  startButton.addEventListener('click', play);

  tracks.addEventListener('change', () => {
    autoplayPending = false;
    setSource(musicSources[tracks.value]);
    play();
  });
  playButton.addEventListener('click', () => {
    autoplayPending = false;
    if (music.paused) play();
    else music.pause();
  });
  music.addEventListener('play', () => {
    autoplayPending = false;
    startButton.hidden = true;
    syncPlayback();
  });
  music.addEventListener('pause', syncPlayback);
  music.addEventListener('error', () => {
    if (music.error) showAudioError();
  });

  upload.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;

    const resume = !music.paused;
    autoplayPending = false;
    startButton.hidden = true;
    music.pause();
    const url = URL.createObjectURL(file);
    setSource(url);
    objectUrl = url;
    tracks.value = '';
    fileName.textContent = file.name;
    fileName.title = file.name;
    fileName.hidden = false;
    if (resume) play();
  });

  // Start the default track without waiting for the poster, fonts or WebGL.
  tryAutoplay();
}
