# AndroClaw 0.2

[English](README.md) · [한국어](README.ko.md) · [日本語](README.ja.md)

在 Android 内运行 OpenClaw 的个人 AI 工作空间。正常安装和设置应用无需另外安装 Termux，也不需要终端命令。

**当前版本为 0.2 测试预览版（版本代码 200）。** [下载签名 APK](https://github.com/rzgrozt/AndroClaw/releases/download/v0.2/AndroClaw-0.2.apk) · [发布信息](https://github.com/rzgrozt/AndroClaw/releases/tag/v0.2)

## 主要界面

- **Assistant**：流式对话、历史和模型搜索、文件和照片、工具审批、停止，以及保留审批要求的重新生成。
- **Activity**：真实审批请求、计划与时区编辑、已保存的执行结果。
- **Mind**：规范的记忆和身份文件、专用助手配置、真实定期检查，以及记忆整合配置与记录。
- **Workspace**：限定范围的文件浏览、技能、频道连接，以及真实浏览器可用状态。

Settings 可从各界面访问。支持明暗主题、减少动态效果和透明度，以及大屏自适应导航。在存储上限内，未发送文字和模型选择可在进程重建后恢复；附件需要重新选择。

## 安装与限制

需要 Android 7.0 及以上、ARM64 或 x86_64、首次下载所需网络和至少 2GB 可用空间。APK 约 9.9MB，完整运行时在首次设置时下载。可覆盖安装到现有官方应用，签名身份保持一致；卸载会删除私人数据。

0.2 是测试预览版。应用户要求，剩余云端 Android 验证已停止，APK 在本地构建并签名。浏览器执行环境、完整通知/横屏/凭据删除验证，以及真机、个人 OAuth、语音/视觉模型和备份恢复仍存在未验证范围。模型推理在所配置的供应方运行。

- [当前文档](docs/androclaw/README.md) · [设备测试](docs/androclaw/DEVICE-TESTING.md)
- [验证结果](docs/androclaw/TEST-REPORT.md) · [能力与限制](docs/androclaw/UI-CAPABILITIES.md)
- [开发指南](android/README.md) · [贡献指南](CONTRIBUTING.md)

继承的独立 CLI/Termux 工作流程保留在[原中文指南](README.upstream.zh.md)中，不应与 0.2 APK 安装流程混淆。
