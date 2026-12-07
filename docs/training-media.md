# 0.6.12 训练常亮与提示音

2026-12-07。开始训练后，运行、设备校准和组间休息时保持前台屏幕常亮。暂停、切到后台或离开训练流程时解除常亮，继续训练时重新开启。

触屏、手动补数和传感器每次有效加数播放约 85 毫秒的 880 Hz 短音。平板支撑每显示一个新秒数播放一声。按钮触碰、撤销、清零与去重信号沿用既有计数语义。最后一声可在正常跳转休息或总结时播完。

`wx.setKeepScreenOn` 从基础库 1.4.0 支持，作用范围为当前小程序。 [微信常亮接口](https://developers.weixin.qq.com/miniprogram/dev/api/device/screen/wx.setKeepScreenOn.html)

`wx.createInnerAudioContext` 从 1.6.0 支持，官方列出 iOS 和 Android 均支持 MP3。播放选项使用 `wx.setInnerAudioOption`，从 2.3.0 支持。`obeyMuteSwitch: false` 在 iOS 上允许媒体播放忽略静音开关，音量仍由设备媒体音量控制。播放使用默认音频驱动和设备音频路由。 [播放器创建](https://developers.weixin.qq.com/miniprogram/dev/api/media/audio/wx.createInnerAudioContext.html) · [播放与释放](https://developers.weixin.qq.com/miniprogram/dev/api/media/audio/InnerAudioContext.html) · [播放选项](https://developers.weixin.qq.com/miniprogram/dev/api/media/audio/wx.setInnerAudioOption.html)

内置音频通过 `wx.getFileSystemManager` 复制到 `wx.env.USER_DATA_PATH`，每次小程序运行最多成功复制一次。文件接口从 1.9.9 支持，读取与写入使用同步方法的基本参数。配合媒体选项的最低基础库为 2.3.0，低版本的常亮和音频能力单独检测。 [文件管理器](https://developers.weixin.qq.com/miniprogram/dev/api/file/wx.getFileSystemManager.html) · [读取文件](https://developers.weixin.qq.com/miniprogram/dev/api/file/FileSystemManager.readFileSync.html) · [写入文件](https://developers.weixin.qq.com/miniprogram/dev/api/file/FileSystemManager.writeFileSync.html) · [本地文件路径](https://developers.weixin.qq.com/miniprogram/dev/framework/ability/file-system.html)

已读取微信官方文档并向 npm 注册表确认最新版 `miniprogram-api-typings` 为 5.3.1。对照项目审计目录中同版本、SHA-512 一致的类型包检查了使用的接口。 [官方类型包](https://www.npmjs.com/package/miniprogram-api-typings/v/5.3.1)

在项目根目录使用 PowerShell 运行检查。

```powershell
npm.cmd test
npm.cmd run check
npm.cmd run check:wechat
```

137 项测试、静态检查和微信模板样式编译通过。新增回归覆盖有效加数、平板计时、最后一声跨页、暂停与后台清理、常亮回调迟到和音频失败后的恢复。FFprobe 确认内置 MP3 时长为 85 毫秒。Android 与 iPhone 的常亮、离线播放和静音开关效果待实测。

实现文件为 `miniprogram/services/training-media.js`、`miniprogram/services/training-page.js`、`miniprogram/assets/audio/count.mp3`。回归文件为 `tests/training-media.test.js` 和 `tests/helpers/runtime.js`。版本和说明更新于 `miniprogram/config/app.js`、`package.json`、`AGENTS.md`、`README.md` 以及本文件。
