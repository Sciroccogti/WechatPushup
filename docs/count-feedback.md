# 0.6.5 每次加数整页变色与慢水波

日期：2026-11-26（Asia/Hong_Kong）。用户要求每次计数增加都改变整个背景并放慢水波，本次为阶段6后的交互修订，不推进阶段7。

## 行为

训练页在同组实际显示数值增加时统一触发反馈：触屏、手动+1、俯卧撑光学、深蹲陀螺仪及仰卧起坐motion都立即更新整页背景。平板支撑运行每增加一秒同样更新；开始/继续和有效触屏仍保留计时反馈，不改变计时算法。

新背景与水波在同次反馈提交，不再等待旧有520ms颜色延迟。背景保持到下一次有效反馈；从同一浅蓝色系选择，相邻颜色按RGB加权明度至少相差18/255以提高可辨性，避免只换到非常接近的蓝色。此值是显示启发式，不代表设备实测或无障碍认证。

水波扩散由560ms延长至1400ms，并使用半透明白色波面和亮色波纹渐隐，使背景立即变色后仍能看到波纹；数字提示1000ms淡出。JS清理时间和波纹动画时长共用1400ms配置。保持12vmax小圆transform扩散与视口裁切，动画不截获触摸。

触屏使用实际clientX/clientY；手动按钮使用本次控件触摸落点，不用滚动后的tap页面坐标。传感器和自动计时无触点时从视口中心扩散。快速连续加数每次立即换色并替换为最新水波，只保留一轮动画和一个清理定时器，旧一轮不能清除新水波或覆盖背景。

校准、未接纳/被去重的传感器周期、长按、无效多点、撤销、清零及重复刷新不重播成功反馈。最后一次达标仍只反馈一次，然后沿原流程休息/总结；新组不重播旧组反馈。暂停补齐计时不产生动画。暂停、后台、卸载继续清理动画，恢复时保留背景但不重播；训练/记录、策略、硬件检测和跨来源去重规则保持。

## 验证

PowerShell命令：

```powershell
Set-Location D:\Codes\WechatPushup
npm.cmd test
npm.cmd run check
npm.cmd run check:wechat
```

- 124项Node测试通过。新增5项反馈回归覆盖三种真实算法模拟信号链路、校准不反馈、一次加数仅一次变色、手动控件落点、快速加数/旧定时器失效、撤销/清零、平板逐秒、暂停/后台恢复/卸载、最后达标进入休息和相邻颜色差异。原长按、多点、600ms和半周期去重测试继续通过。
- 静态检查通过，104个JS/JSON，正式12页、独立Demo1页。微信内置wcc/wcsc编译通过：正式15份WXML/17份WXSS，Demo1份WXML/2份WXSS。
- 本机无界面Chrome把实际训练模板按合成触屏数据近似渲染，检查0/350/950/1400ms状态：计算动画时长1.4秒、缩放逐步增长、最终透明度0；固定背景覆盖390×700整视口且与页面底色一致，动画图层pointer-events为none。截图已复核。临时脚本与报告在 `.audit/settings-layout/slow-feedback.js`、`slow-feedback-report.json`，截图为同目录 `slow-feedback-*.png`。

未新增API、依赖、权限或数据迁移。本次没有运行微信开发者工具GUI、Android或iPhone；浏览器近似和算法模拟不等于原生动画或实际传感器通过。请真机复核：

1. 三个计次项目触屏、手动和传感器有效加数时，整页背景即时且明显变色；校准和被去重信号不额外变色。
2. 波纹约1.4秒慢速扩散淡出，快速计数可立即换色；按钮和大触区不被动画阻挡。
3. 平板每秒变色、暂停停止反馈，触屏不影响计时；后台/锁屏/返回不会出现旧动画或旧颜色回写。
4. 小屏、页面滚动后的触点落点正确，文字与大按钮保持可读，实际流畅度待设备验证。

## 文件清单

```text
AGENTS.md
README.md
docs/count-feedback.md
docs/validation-results.md
package.json
miniprogram/config/app.js
miniprogram/pages/training/index.wxml
miniprogram/pages/training/index.wxss
miniprogram/services/training-page.js
miniprogram/utils/touch-feedback.js
tests/touch-interaction.test.js
```
