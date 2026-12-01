# 饮食记录 iPhone App（React Native + Expo）

对接 `https://kofo.top` 个人饮食与体重记录服务端。

## 日常开发与手机预览（Expo Go）

```bash
npm install
npx expo start
# 若电脑开了代理导致局域网扫码连不上，改用：
npx expo start --tunnel
```

用 iPhone 打开 **Expo Go** 扫描终端里的二维码即可运行。

## GitHub Actions 免费云编译（产出 `.ipa`）

1. 将本仓库推送到 GitHub（公开仓库 macOS 编译不限次数；私有仓库每月约 8–12 次）。
2. 在 GitHub 仓库的 **Actions → Build Unsigned iOS IPA → Run workflow** 手动触发，或推送 `v*` 标签自动触发。
3. 编译完成后在 Artifacts 里下载 `diet-app-unsigned-ipa` 并解压得到 `.ipa`。
4. 在 Windows 上打开 **Sideloadly**，数据线连接 iPhone，拖入 `.ipa`，登录自己的 Apple ID 签名安装（免费 Apple ID 每 7 天续签一次，支持 Wi-Fi 自动续签）。

## 安全说明

- 管理员 `X-API-Key` 仅通过 `expo-secure-store` 保存在 iPhone 系统钥匙串中，不写入代码或仓库。
