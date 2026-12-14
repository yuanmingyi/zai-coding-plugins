# 用量查询技能

执行用量查询并返回结果。

## 关键约束

**命令只执行一次。** 无论成功还是失败，都只执行一次并返回结果。

## 执行

### 执行查询

```bash
{{zai-deploy}} usage
```

命令会在 stdout 输出且只输出一个 JSON 对象：

- `success: true`：`platform` 为 `ZAI` 或 `ZHIPU`。`data.modelUsage`、`data.toolUsage`、`data.quotaLimit` 是用量数据，`data.window` 是查询的时间范围。
- `success: false`：由 `error.code`、`error.message`、`error.hint` 说明失败原因。例如 `AUTH_TOKEN_MISSING`、`BASE_URL_MISSING`、`UNSUPPORTED_BASE_URL` 表示环境变量未配置正确，`API_ERROR` 或 `NETWORK_ERROR` 表示请求失败。

退出码非 0 时同样会输出该 JSON 对象。读取 JSON 即可，不要重复执行命令。

### 返回结果

向调用方返回：
- **成功**：`platform` 的值和用量数据（`data`）。
- **失败**：`error.message`、`error.hint` 以及可能的原因。
