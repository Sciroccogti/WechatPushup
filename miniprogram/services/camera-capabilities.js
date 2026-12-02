function atLeast(version, minimum) {
  const a = String(version || '').split('.').map(Number);
  const b = minimum.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if (!Number.isFinite(a[i])) return false;
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return true;
}

function inspectCapabilities(api) {
  let info = {};
  try {
    info = typeof api.getDeviceInfo === 'function' ? api.getDeviceInfo() : api.getSystemInfoSync();
    if (typeof api.getAppBaseInfo === 'function') info = Object.assign({}, info, api.getAppBaseInfo());
  } catch (_) { /* 检测失败时保守降级 */ }
  const reason = !['android', 'ios'].includes(info.platform) ? '请在手机微信中使用光学计数。' :
    !atLeast(info.SDKVersion, '2.32.3') ? '当前微信版本不支持光学计数，请更新微信后重试。' :
    typeof api.createCameraContext !== 'function' || typeof api.authorize !== 'function' ||
    typeof api.requirePrivacyAuthorize !== 'function' || typeof api.onNeedPrivacyAuthorization !== 'function' ||
    typeof api.canIUse !== 'function' ||
    !api.canIUse('camera.frame-size') || !api.canIUse('CameraContext.onCameraFrame') ||
    !api.canIUse('CameraFrameListener.start') ? '当前设备无法使用光学计数。' : '';
  return { canCamera: !reason, reason };
}

module.exports = { inspectCapabilities, atLeast };
