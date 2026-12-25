# GYC Sound HAR

API 14–18 不读取或传递 volumeMode，沿用系统音量策略。API 19 起保留宿主参数。

> 本轮 HAR/OHPM `1.0.4` 候选最低 HarmonyOS API14（5.0.2），target 统一为 6.0.2（API 22），尚未发布。Maven/Git Pod 原有候选及渠道状态见根 README；SDK产物、精确消费与设备音频分别验收。

鸿蒙包通过私有 OHPM 安装，以下版本以 Jenkins 归档回执和 Registry 精确安装结果为准。

原生 SoundPlayer 与 Kuikly SoundModule，宿主提供 rawfile。详见仓库根 README。
安装坐标 `@gycrosskit/sound@1.0.4`；发布状态以 OHPM 查询和独立安装验收为准。

```sh
ohpm install @gycrosskit/sound@1.0.4
```
