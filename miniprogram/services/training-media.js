const COUNT_TONE = '/assets/audio/count.mp3';
const COUNT_TONE_MS = 120;

// 屏幕常亮对整个小程序生效。串行提交，防止延迟的开启覆盖后台清理。
let screenOwner = null;
let screenOn = false;
let screenPending = false;
let localCountTone;
function syncScreen(api) {
  const keepScreenOn = screenOwner !== null;
  if (screenPending || keepScreenOn === screenOn || typeof api.setKeepScreenOn !== 'function') return;

  screenPending = true;
  function complete(applied) {
    if (applied) screenOn = keepScreenOn;
    screenPending = false;
    if (keepScreenOn !== (screenOwner !== null)) syncScreen(api);
  }
  try {
    api.setKeepScreenOn({ keepScreenOn, success: () => complete(true), fail: () => complete(false) });
  } catch (_) { complete(false); }
}

function countTonePath(api) {
  if (localCountTone) return localCountTone;
  if (api.env && api.env.USER_DATA_PATH && typeof api.getFileSystemManager === 'function') {
    try {
      // 将内置资源复制到微信本地文件路径，适配无法直接播放代码包路径的客户端。
      const files = api.getFileSystemManager();
      const path = api.env.USER_DATA_PATH + '/training-count.mp3';
      files.writeFileSync(path, files.readFileSync(COUNT_TONE));
      localCountTone = path;
      return path;
    } catch (_) { /* 尝试直接播放内置资源 */ }
  }
  return COUNT_TONE;
}

function createTrainingMedia(api) {
  let audio = null;
  let releaseTimer = null;
  const media = {
    setScreenOn(enabled) {
      if (enabled) screenOwner = media;
      else if (screenOwner === media) screenOwner = null;
      else if (screenOwner) return;
      syncScreen(api);
    },
    prepareAudio() {
      if (audio || typeof api.createInnerAudioContext !== 'function') return;
      try {
        // 微信媒体播放器在 iOS 上按媒体音量播放，不受静音开关影响。
        if (typeof api.setInnerAudioOption === 'function') {
          try { api.setInnerAudioOption({ obeyMuteSwitch: false, fail() {} }); } catch (_) { /* 使用设备默认设置 */ }
        }
        const player = api.createInnerAudioContext();
        audio = player;
        player.onError(() => {
          if (audio === player) media.releaseAudio();
        });
        player.src = countTonePath(api);
      } catch (_) { media.releaseAudio(); }
    },
    playCount(finishAfterTone = false) {
      media.prepareAudio();
      if (!audio) return;
      clearTimeout(releaseTimer);
      releaseTimer = null;
      try {
        if (!audio.paused) audio.stop();
        audio.play();
        // 达标后立即切换页面时，让最后一声短音自然播完。
        if (finishAfterTone) releaseTimer = setTimeout(() => media.releaseAudio(), COUNT_TONE_MS);
      } catch (_) { media.releaseAudio(); }
    },
    releaseAudio(allowFinalTone = false) {
      if (allowFinalTone && releaseTimer !== null) return;
      clearTimeout(releaseTimer);
      releaseTimer = null;
      if (!audio) return;
      const player = audio;
      audio = null;
      try { player.destroy(); } catch (_) { /* 音频错误不影响训练 */ }
    }
  };
  return media;
}

module.exports = { createTrainingMedia };
