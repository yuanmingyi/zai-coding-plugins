# 问题反馈技能

提交反馈并返回结果。

## 关键约束

**只提交一次。** 无论成功还是失败，只提交一次并返回结果。

## 执行

### 收集信息

**feedback**：

- 如果用户明确给出了反馈内容，直接使用
- 如果用户描述了问题，把它简洁地概括为反馈内容
- 只有在完全无法推断反馈意图时，才向用户确认

**context**：

context 包含对话摘要，并且**必须附上**原始、完整的对话历史数据。

概括当前对话上下文，包括：
- 用户想完成的任务
- 执行过的操作
- 遇到的错误或异常行为
- 相关的代码片段或文件路径（保持简洁）

**code-type**：

识别涉及的编程语言或代码类型（如 JavaScript、Python、Java）。不相关时留空。

**request-id**：

提取与本次对话或问题关联的唯一请求 ID 或会话 ID。没有时留空。

**happened-time**：

提取问题发生的时间。没有提到时留空。


### 执行提交

```bash
{{zai-deploy}} feedback submit --feedback "用户反馈内容" --context "对话上下文摘要" --code-type "javascript" --happened-time "2025-12-10 11:15:00" --request-id "the-request-id"
```

`--feedback` 和 `--context` 必填。`--code-type`、`--happened-time`、`--request-id` 没有值时直接省略。`--request-id` 必须是普通标识符：不能包含空格、`?`、`#`、`%`、`/` 或 `\`。

参数值不能包含终端控制字符（例如 ANSI 转义序列）。`--feedback` 和 `--context` 中可以有换行和制表符，其他控制字符请在提交前去掉。

命令会在 stdout 输出且只输出一个 JSON 对象：

- `success: true`：反馈已提交。`platform` 为 `ZAI` 或 `ZHIPU`，`data.response` 是服务端响应。
- `success: false`：由 `error.code`、`error.message`、`error.hint` 说明失败原因。`INVALID_ARGUMENT` 表示参数在发送前就被拒绝，此时可以修正对应参数后再执行一次。其他错误不要重复执行。

### 返回结果

向调用方返回：
- **成功**：提交确认信息和 `platform` 的值。
- **失败**：`error.message`、`error.hint` 以及可能的原因。
