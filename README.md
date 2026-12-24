# 森森不息 · FOREST SHUFFLE

《森森不息》（Forest Shuffle）2～5 人原版标准生态策略联机 Web 桌游，支持基础版 180 张完整牌库及 3 大官方扩展包（阿尔卑斯、林缘、探索），内置交互式新手教程、智能 AI 补位/托管、实时计分明细与战绩榜，并支持接入 **OpenPlayYard** 统一账号登录。

## 功能特性

- **完整基础版 + 三大官方扩展**：支持自由勾选 0～3 个扩展（阿尔卑斯 `alpine`、林缘 `woodland_edge`、探索 `exploration`），包含 120+ 张物种与洞穴 WebP 卡面美术。
- **2～5 人实时联机与人机开练**：基于 Node.js + Express + `ws` 的权威房间服务端，支持 4 位房间码与邀请链接加入、一键人机开练、断线重连与 AI 临时托管。
- **OpenPlayYard 统一账号集成**：启用 `TRUST_PROXY_AUTH=1` 后，自动读取反向代理（Caddy `forward_auth`）下发的 `X-OPY-User-Id`、`X-OPY-Username`、`X-OPY-Nickname`、`X-OPY-Role` 请求头：
  - 将玩家 `clientId` 与 OpenPlayYard 账号 ID 确定性绑定，跨设备/换浏览器可自动重连回原座位；
  - 服务端强制同步 OpenPlayYard 账号昵称，前端自动锁定昵称展示并同步胜率统计；
  - 支持在 OpenPlayYard 嵌入式窗口中点击返回按钮关闭当前窗口。
- **交互式新手教程与图鉴**：内置 8 步分步交互教程、全物种规则图鉴及实时计分明细。

## 快速开始

需要 Node.js 18+：

```bash
npm install
npm start
```

默认监听 `http://127.0.0.1:3028`。

### 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | 服务端监听地址 |
| `PORT` | `3028` | 服务端监听端口 |
| `TRUST_PROXY_AUTH` | 未开启 | 设为 `1`（或传入 `--trust-proxy-auth`）时信任反向代理注入的 `X-OPY-*` 平台账号头 |
| `FOREST_SHUFFLE_DATA_DIR` | `STATE_DIRECTORY` 或 `./data` | 战绩统计文件 `win-stats.json` 存储目录 |

## 运行测试

```bash
npm test
```

## OpenPlayYard 服务器部署

仓库在 `deploy/forest-shuffle.service` 提供了配合 OpenPlayYard 与 Caddy `forward_auth` 的 systemd 配置：

```bash
git clone git@github.com:ngrxmu/forest-shuffle.git /opt/forest-shuffle
cd /opt/forest-shuffle
npm ci --omit=dev
sudo cp deploy/forest-shuffle.service /etc/systemd/system/forest-shuffle.service
sudo systemctl daemon-reload
sudo systemctl enable --now forest-shuffle
```

在 OpenPlayYard 的 Caddyfile 中将 `/forest-shuffle/*` 通过 `forward_auth 127.0.0.1:8080`（`/api/auth/verify`）剥离前缀后反代至 `127.0.0.1:3028` 即可上线。
