# 第三方组件

源码直接使用 Node.js 内置模块和浏览器 API。仓库不附带模型权重、外部素材、FFmpeg 或 Node.js 二进制文件。

| 组件 | 使用方式与上游说明 |
| --- | --- |
| [Node.js](https://github.com/nodejs/node/blob/main/LICENSE) | 源码版使用本机安装。桌面构建需提供与运行时版本一致的许可文件，随安装包以 `NODE-LICENSE` 分发。 |
| [FFmpeg 与 ffprobe](https://ffmpeg.org/legal.html) | 通过本地子进程调用。编解码器和许可条件随构建选项变化。 |
| [Transformers.js 3.7.2](https://github.com/huggingface/transformers.js/tree/3.7.2) 与 [ONNX Runtime](https://github.com/microsoft/onnxruntime/blob/main/LICENSE) | 按需下载 Transformers.js 发行包里的推理脚本与 WebAssembly 文件。 |
| [Xenova/whisper-tiny](https://huggingface.co/Xenova/whisper-tiny/tree/5332fcc35e32a33b86612b9a57a89be7906102b1) | 自动字幕使用多语量化模型。参见[模型卡](https://huggingface.co/Xenova/whisper-tiny)。 |
| [MediaPipe Tasks Vision 0.10.14](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/0.10.14) 与 [Selfie Segmenter](https://ai.google.dev/edge/mediapipe/solutions/vision/image_segmenter#models) | 本机人像分割使用 Web 运行库和 float16 第 1 版模型。 |
| [NSIS](https://nsis.sourceforge.io/License) | 构建 Windows 启动器和安装程序。桌面窗口使用系统 WebKit 或用户安装的浏览器。 |

[下载清单](models.json)列出请求地址、字节数与 SHA-256。只有启用相关功能时才需要获取组件。网络请求会连接 jsDelivr、Hugging Face 或 Google 存储服务。项目 MIT 许可仅覆盖项目自身内容。重新分发桌面包、缓存或额外编解码器时，请查阅所用版本附带的许可和声明。
