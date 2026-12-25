# 更新记录

## 1.0.4

- HarmonyOS HAR 候选（未发布）。最低兼容版本调整为 HarmonyOS 5.0.2（API 14），目标版本统一为 API 22。API 14–18 不读取或传递 volumeMode，沿用系统音量策略。API 19 起保留宿主参数。

## 1.0.3 （HAR 候选，尚未发布）

- 最低HarmonyOS兼容版本降至API20（6.0.0），生产与独立HAR消费者同步；target保持26.0.0。
- 播放器、音频属性、seek代次与资源释放保持；Maven/Git Pod候选及Renderer依赖范围不变。
- SDK打包、产物最低版本与精确消费须通过受管入口另验，不复用旧版设备证据。

## 1.0.2

- 宿主在构造播放器或模块时传入 audioRendererInfo，复制为实例配置，远端/本地使用同一策略。
- 重播先暂停并等待 seekDone；连续请求、换址和释放不会认领旧回调。
- 桥接先拒绝非法 JSON 根和未知方法，不再改变已有播放器。

## Native/HAR 1.0.1

- iOS Git Pod 使用 `native-1.0.1`，HAR/OHPM 使用 `har-1.0.1`；Maven 保留 `1.0.0`，不重发未修改的 KMP 产物。
- Renderer 版本由宿主选择：Pod 声明 `>= 2.29.1, < 3.0`，HAR 声明 `^2.29.1`；范围不代替实际消费验证。
- 旧 Tag/归档/摘要保持不变；发布与精确公开消费状态见对应 Release，设备验收单独记录。

## 1.0.0（未发布）

- Maven、iOS Pod 与 OHPM 统一版本为 1.0.0；同仓模块使用同版，Kuikly 配套保持 2.29.1。
- 本地源码/产物消费与设备、远程发布验收分别记录；不覆盖旧标签或修改历史发布字节。

## 0.1.2（2026-10-08）

- 远端可播放判断复用 SoundState.phase，删除重复 remoteReady 状态；保留 generation、重播、回退和释放保护。
- Kotlin/Maven 继续使用 0.1.5；公开 API 不变。

## 0.1.1（2026-10-08）

- iOS AVPlayer流式远程准备；补A/i/O重入、准备代次与终态释放，保留本地回退。

## 0.1.0

- 抽离短音效 HTTPS 预缓冲、重播、宿主 rawfile 回退和 Kuikly 接入。
