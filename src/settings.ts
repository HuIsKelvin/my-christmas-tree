export function setupSettings() {
  const details = document.querySelector<HTMLDetailsElement>('.settings')!;
  const summary = details.querySelector<HTMLElement>('summary')!;
  const speed = document.querySelector<HTMLInputElement>('#speed')!;
  const speedValue = document.querySelector<HTMLOutputElement>('#speed-value')!;
  const music = document.querySelector<HTMLAudioElement>('#music')!;
  const playButton = document.querySelector<HTMLButtonElement>('#play-music')!;
  const upload = document.querySelector<HTMLButtonElement>('#open-audio')!;
  const fileInput = document.querySelector<HTMLInputElement>('#audio-file')!;
  const track = document.querySelector<HTMLElement>('#track-title')!;
  const status = document.querySelector<HTMLElement>('#music-status')!;

  let objectUrl: string | undefined;
  details.hidden = false;
  speed.addEventListener('input', () => {
    speedValue.value = `${speed.value}×`;
    speed.setAttribute('aria-valuetext', speedValue.value);
  });
  document.addEventListener('click', event => {
    if (details.open && event.target instanceof Node && !details.contains(event.target)) details.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && details.open) {
      details.open = false;
      summary.focus();
    }
  });

  function syncPlayback() {
    playButton.textContent = music.paused ? '播放音乐' : '暂停音乐';
  }

  function showAudioError() {
    status.textContent = '无法播放这段音频，请试试 MP3、M4A 或 WAV 文件。';
    syncPlayback();
  }

  function play() {
    status.textContent = '';
    music.play().catch((error: DOMException) => {
      if (error.name !== 'AbortError') showAudioError();
    });
  }

  playButton.addEventListener('click', () => {
    if (music.paused) play();
    else music.pause();
  });
  music.addEventListener('play', syncPlayback);
  music.addEventListener('pause', syncPlayback);
  music.addEventListener('error', showAudioError);

  upload.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;

    const resume = !music.paused;
    music.pause();
    const previousUrl = objectUrl;
    objectUrl = URL.createObjectURL(file);
    music.src = objectUrl;
    if (previousUrl) URL.revokeObjectURL(previousUrl);
    track.textContent = file.name;
    track.title = file.name;
    status.textContent = '';
    if (resume) play();
  });
}
