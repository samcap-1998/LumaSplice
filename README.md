# 叠光 · LumaSplice

一款轻量的本地视频剪辑器。你可以手动剪辑，也可以让 Codex 等 MCP 客户端操作同一条时间线，回到画面里检查每一次修改。

Local-first video editor with a Chinese interface and 36 MCP tools. Download the Windows x64 or Apple Silicon installer below, or run from source with Node.js. No account required.

**下载安装 v0.4.0 预览版**　[Windows x64 · EXE](https://github.com/samcap-1998/LumaSplice/releases/download/v0.4.0/LumaSplice-0.4.0-Windows-x64.exe)　|　[Mac Apple Silicon · PKG](https://github.com/samcap-1998/LumaSplice/releases/download/v0.4.0/LumaSplice-0.4.0-Mac-arm64.pkg)　|　[安装说明与校验文件](https://github.com/samcap-1998/LumaSplice/releases/tag/v0.4.0)

桌面版内置 Node.js。Mac 版需要 macOS 14 或更新版本，不支持 Intel Mac。两版均未使用开发者证书签名，Mac 版未公证，系统可能阻止安装。

[源码启动](#从源码启动) · [使用手册](GUIDE.md) · [MCP 工具表](GUIDE.md#接入-codex-和其他-mcp-客户端) · [参与开发](CONTRIBUTING.md) · [MIT](LICENSE)

![叠光中打开的内置示例《山野来信》，左侧为调色与直方图，下方为五轨时间线](assets/editor.jpg)

## 从源码启动

在仓库根目录使用 [Node.js](https://nodejs.org/) 22 或更新版本运行一条命令。

```sh
npm start
```

用桌面版 Chrome 打开 [127.0.0.1:4387](http://127.0.0.1:4387)。首次启动自带 16 秒的《山野来信》，无须准备素材。按空格播放，选中镜头后按 S 分割，按 ⌘ / Ctrl + Z 撤销。

**退出前先保存。** 自动保存默认关闭。工程保存剪辑参数与素材引用，手动拖入的文件在刷新后需要重新关联。详见[工程和素材](GUIDE.md#工程和素材)。

## 用同一份素材剪两个版本

1. **剪主片**　从 6 套模板开始，或自行添加轨道、框选编组、调整转场和速度曲线。每条时间线最多 64 轨。
2. **做竖版**　点击「创建变体」，单独修改画幅、构图和字幕。两条时间线共用素材，可以跨线移动或复制片段。
3. **调画面与声音**　用直方图和亮度波形检查画面，调整 HSL 和 RGB 曲线。对照音频波形添加音量关键帧或交叉淡化。
4. **选择交付范围**　按 I 和 O 标记入点、出点。可以导出视频、WAV、单帧 PNG 或字幕 SRT。见[导出设置与限制](GUIDE.md#导出)。

## 让 Codex 参与剪辑

保持编辑器服务运行，在仓库根目录另开终端，使用已安装的 Codex CLI 注册标准 MCP stdio 服务。

```sh
codex mcp add lumasplice -- node "$PWD/mcp.js"
```

其他客户端将命令设为 `node`，参数填 `mcp.js` 的绝对路径。连接后可以从只读操作开始。

> 列出当前工程的时间线，告诉我各自的画幅和时长，再检查第一条时间线有哪些字幕。保留工程原样。

客户端能读取素材名和字幕，也能修改和保存工程。请只接入可信客户端。导出请求需要在编辑器里确认。更多示例见[接入指南](GUIDE.md#接入-codex-和其他-mcp-客户端)。

## 哪些功能需要额外组件

| 功能 | 本机要求 |
| --- | --- |
| 常规剪辑、调色、运动跟踪、平移防抖 | Node.js 与桌面浏览器，推荐 Chrome |
| 自动字幕、人像抠图 | 首次使用分别下载约 66 MB、10 MB，下载后在本机推理 |
| 倒放、运动补帧、逐帧视频导出 | 另装 FFmpeg，编码格式取决于本机构建 |
| 通过素材目录读取音视频时长 | 在 PATH 中提供 ffprobe |

调色为 SDR，跟踪与防抖以平移为主。正式交付前请核对目标平台的编码兼容性和音画同步。

## 贡献与许可

运行 `npm test` 检查时间线和 MCP 等核心功能。欢迎提交可复现的问题和小范围改动。请先阅读[贡献指南](CONTRIBUTING.md)和[安全说明](SECURITY.md)。

仓库代码和内置程序绘制的示例采用 [MIT 许可](LICENSE)。可选模型、运行库与外部工具见[第三方组件](THIRD_PARTY.md)。
