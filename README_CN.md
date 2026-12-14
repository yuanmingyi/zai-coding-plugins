# Z.ai 编程插件市场

[English](./README.md)

Claude Code 插件集合，旨在提升编程效率和提供 GLM Coding Plan 相关功能插件。

## 可用插件

| 插件 | 描述 | 命令 |
|------|------|------|
| **glm-plan-usage** | 查询 GLM Coding Plan 的配额和使用统计 | `/glm-plan-usage:usage-query` |
| **glm-plan-bug** | 提交 GLM Coding Plan 的反馈和问题报告 | `/glm-plan-bug:case-feedback` |
| **glm-plan-deploy** | 快速部署用户项目到云端 | `/glm-plan-deploy:deploy-arbitrary` |


## 前置要求

- Node.js 18 或更高版本
- 安装 Claude Code CLI

## 快速开始

### 在 Claude Code 中安装插件市场以访问这些插件。

1. 安装插件市场

```shell
claude plugin marketplace add yuanmingyi/zai-coding-plugins
```

2. 从插件市场安装插件

```shell
claude plugin install glm-plan-usage@zai-coding-plugins
```

```shell
claude plugin install glm-plan-bug@zai-coding-plugins
```

```shell
claude plugin install glm-plan-deploy@zai-coding-plugins
```

### 使用插件

1. 进入项目目录并启动 Claude Code：

```bash
claude
```

2. 在 Claude Code 中运行以下命令：

```bash
/glm-plan-usage:usage-query
```

```bash
/glm-plan-bug:case-feedback 在此输入你的反馈
```

```bash
/glm-plan-deploy:deploy-arbitrary [部署html文件路径]
```

```bash
/glm-plan-deploy:status
```

```bash
/glm-plan-deploy:delete-project
```

## zai-deploy CLI

所有插件都调用同一个面向 AI agent 的 CLI：`zai-deploy`（源码在 [`packages/zai-deploy-cli`](./packages/zai-deploy-cli)）。每个插件的 `cli/` 目录里是它的生成副本，因此 CLI 和 agent 指令的版本始终一致：

- 插件里的 skill 和 agent 文件只是桩。每个桩都会执行 `zai-deploy skill print <name> --expect-version <version>` 并按输出执行，并在 `metadata.requires-zai-deploy` 中声明所需的 CLI 版本。
- 桩声明的版本与 CLI 版本不一致时，`skill print` 会在正文顶部加上警告横幅，并向 stderr 输出警告；加 `--strict` 时直接以 `VERSION_MISMATCH` 失败（退出码 6）。
- 默认输出一个 JSON 对象（`success`、`cliVersion`、`schemaVersion`、`command`、`data`、`warnings`、`error`）。退出码：0 成功，1 失败，2 用法错误，3 配置错误，4 API 错误，5 网络错误，6 版本不一致。完整约定见 `zai-deploy schema [<command>]`。
- 会产生变更的命令都支持 `--dry-run`：只在本地校验输入，不发任何网络请求。
- 指令有中英文两版。ZHIPU 用户默认中文，可以用 `--lang` 或 `ZAI_DEPLOY_LANG` 覆盖。

```bash
node plugins/glm-plan-usage/cli/bin/zai-deploy.js schema
node plugins/glm-plan-usage/cli/bin/zai-deploy.js usage --fields quotaLimit
```

开发：在 `packages/zai-deploy-cli` 下修改 CLI，然后运行 `node scripts/sync-cli.mjs`，把 CLI 复制到各插件并同步插件和桩的版本。CI 会运行 `node scripts/sync-cli.mjs --check`，并在 `packages/zai-deploy-cli` 中运行 `npm test`。

## 使用示例

### 查询 GLM Coding Plan 使用统计

查看当前配额和使用情况：

```bash
/glm-plan-usage:usage-query
```

### 提交 GLM Coding Plan 反馈

报告问题或提供反馈：

```bash
/glm-plan-bug:case-feedback 我的套餐遇到了一个问题
```

### 部署项目到云端

一键部署当前目录：

```bash
/glm-plan-deploy:deploy-arbitrary
```

查询当前项目最近一次部署结果

```bash
/glm-plan-deploy:status
```

删除当前项目在云端的部署实例
```bash
/glm-plan-deploy:delete-project
```

## 贡献

欢迎贡献代码！请随时提交 Issue 或 Pull Request。

## 许可证

Apache License 2.0
