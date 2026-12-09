# EasyMD 桌面客户端打包指南（macOS 免费版 & Windows）

本项目已内置完整的 **macOS（`.dmg` / `.zip`，无需购买 $99/年 Apple Developer 证书）** 与 **Windows（NSIS 安装包 `.exe` / 免安装绿色版 `.exe`）** Electron 桌面端架构，所有核心功能均已本地原生化：

- **内置本地代理服务**：桌面端启动时自动在 `127.0.0.1` 随机端口运行内置服务，`/api/article-proxy`（公众号/网页文章及封面抓取、图片防盗链拉取）、`/api/oss-proxy`、`/api/tidb-proxy` 全部 100% 本地可用，无需额外部署云端代理。
- **23+ 平台免插件直发**：内置独立登录窗口与持久化 Cookie 会话，无需再安装 Chrome 浏览器插件。
- **系统级安全存储与暗色联动**：图床/云同步凭据自动调用 macOS Keychain / Windows DPAPI 加密，窗口底色与菜单自动跟随系统浅色/暗色主题，完整支持 macOS 原生快捷键（`Cmd+C/V/X/A/Z/Q/W`）。

---

## 方式一：推送代码到 GitHub 自动打包 Mac + Windows（推荐）

即使你只有一台电脑，只要把代码推到 GitHub，内置的 `.github/workflows/build-desktop.yml` 就会**自动同时打包** Mac 和 Windows 安装包（完全免费，无需购买苹果开发者账号）：

1. **推送代码即自动触发**：每次 `git push` 到 `main` / `master` / `muse` 分支，GitHub Actions 会自动在免费云端 Mac 和 Windows 机器上并行打包：
   - **下载方式 1（最方便）**：直接打开仓库右侧 **Releases** 页面，在「`EasyMD 最新桌面版`」里下载 `.dmg` / `.exe`。
   - **下载方式 2**：打开仓库顶部 **Actions → Build Mac & Windows Installers**，点进最新一次绿色记录，在底部 **Artifacts** 下载。
2. **手动触发构建**：在 **Actions → Build Mac & Windows Installers → Run workflow** 可随时手动指定只打 `arm64` / `x64` 或双架构。
3. **发布正式版本号**：推送 `v` 开头标签即可自动创建正式 Release 并附上全部安装包与校验文件 `SHA256SUMS.txt`：
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```

> 若仓库首次运行 Actions 提示 Release 权限不足，请在 GitHub 仓库进入 **Settings → Actions → General → Workflow permissions**，勾选 **Read and write permissions** 并保存即可。

---

## 方式二：本机直接打包

确保本机已安装 Node.js 20+，先安装基础依赖：

```bash
npm install
```

### 1. 在 Mac 上打免费 macOS 安装包（`.dmg` + `.zip`）
```bash
# 同时构建 Apple Silicon (M1/M2/M3/M4) 与 Intel 双架构
npm run electron:build:mac

# 或者仅构建本机架构（速度更快）：
npm run electron:build:mac:arm64   # Apple Silicon 芯片
npm run electron:build:mac:x64     # Intel 芯片
```

### 2. 在 Windows 上打 `.exe` 安装包
```bash
# 同时生成 NSIS 安装包 (.exe) 与免安装绿色版 (.exe)
npm run electron:build:win

# 仅生成免安装绿色版 (.exe)
npm run electron:build:portable
```

打包完成后，安装包统一输出在 `dist_electron/` 目录下。

---

## macOS 免费未签名安装包首次打开说明

由于未购买苹果每年 $99 的 Developer ID 证书，macOS 对网络下载的免费 `.dmg` 会附带隔离标记（Quarantine），首次打开可能提示「无法验证开发者」或「已损坏，无法打开」。

将 **EasyMD.app** 拖入「应用程序」后，任选其一即可永久解除提示：

1. **一行终端命令（最稳妥，兼容 macOS 13 / 14 / 15 Sequoia）**：
   ```bash
   xattr -cr /Applications/EasyMD.app
   ```
   执行后正常双击打开即可。
2. **系统设置允许**：打开「系统设置 → 隐私与安全性」，在底部找到被拦截的 EasyMD，点击「仍要打开」。
