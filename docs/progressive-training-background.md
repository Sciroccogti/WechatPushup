# 0.6.6 训练背景逐次加深

每次有效加数后，训练内容区立即切换到更深的蓝色。触屏、手动加数和传感器共用这一反馈，平板支撑每增加一秒也会加深背景。休息后进入下一组时，颜色从上一组结束时继续加深。开始新的一次训练时，从浅色重新开始。

前8次使用较大的色差，之后逐次微调。第100次达到最深蓝 `#6ca0dc`，继续计数仍播放1.4秒水波。训练说明与状态文字使用深蓝 `#182e49`，在最深背景下的计算对比度约为5.0:1。暂停、撤销和清零时保留已达到的背景色。平板支撑没有增加秒数的轻触只播放水波。

在项目根目录的 PowerShell 运行以下命令。

```powershell
npm.cmd test
npm.cmd run check
npm.cmd run check:wechat
```

125项测试、静态检查和微信 WXML/WXSS 编译通过。回归覆盖连续加深、传感器去重、平板逐秒反馈、跨组续色和最深背景下的文字对比度。微信真机上的逐次色差和动画流畅度待验证。

改动文件如下。

- `miniprogram/utils/touch-feedback.js`
- `miniprogram/services/training-page.js`
- `miniprogram/pages/training/index.wxss`
- `tests/touch-interaction.test.js`
- `miniprogram/config/app.js`、`package.json`
- `AGENTS.md`、`README.md`、`docs/progressive-training-background.md`

## 0.6.7 色轮与计划目标

2026-12-03。自由训练与能力测试使用蓝、紫、玫红、红、橙、黄、绿、青八种颜色。每10次走完一个色相，第10次显示最深色，第11次从下一色的浅档开始，色轮用完后循环。平板按运行秒数计算。

计划训练每组使用一种颜色。背景按本组已完成量除以目标推进，完成目标时显示最深色，下一组从下一色的浅档开始。调整目标、撤销或清零后，背景按新进度重新计算。目标很大时，相邻两次可能显示同一色值，最终最深色在达标时出现。

修改了 `miniprogram/utils/touch-feedback.js`、`miniprogram/services/training-page.js`、`tests/touch-interaction.test.js`、`miniprogram/config/app.js`、`package.json`、`AGENTS.md`、`README.md` 和本说明。沿用上方三条 PowerShell 命令，127 项测试、静态检查和微信模板样式编译通过。软件回归覆盖色轮循环、不同组目标、计时及最深档文字对比度。微信真机上的颜色和水波表现待验证。

## 0.6.8 加深色轮的最深档

2026-12-03。八种颜色从原来的浅色起点加深至更深的终点。训练数字和提示随整页背景的亮度从深蓝调整为近黑或白色。

修改文件为 `miniprogram/utils/touch-feedback.js`、`miniprogram/services/training-page.js`、`miniprogram/pages/training/index.wxml`、`miniprogram/pages/training/index.wxss`、`tests/touch-interaction.test.js`、`miniprogram/config/app.js`、`package.json`、`AGENTS.md`、`README.md` 及本说明。沿用上方 PowerShell 命令，127 项测试、静态检查和微信模板样式编译通过。自由训练色轮各档的文字对比度计算值均至少为 4.5:1。微信真机上的色差和水波效果待验证。
