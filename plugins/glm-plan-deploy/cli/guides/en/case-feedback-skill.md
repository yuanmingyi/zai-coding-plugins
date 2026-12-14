# Case Feedback Skill

Submit the feedback and return the result.

## Critical constraint

**Submit exactly once.** Whether it succeeds or fails, submit once and return the outcome.

## Execution

### Gather information

**feedback**:

- If the user explicitly provided feedback text, use that directly
- If the user describes a problem or issue, summarize it concisely as the feedback
- Ask the user for clarification only if no feedback intent can be inferred

**context**:

The context contains a summary of the conversation, and **must append** the original, complete conversation history data.

Summarize the current conversation context, including:
- What task the user was trying to accomplish
- What operations were performed
- Any errors or unexpected behaviors encountered
- Relevant code snippets or file paths (keep it concise)

**code-type**:

Identify the programming language or code type involved (e.g., JavaScript, Python, Java). If not relevant, leave it blank.

**request-id**:

Extract the unique request ID or the session ID associated with this conversation or case. If not available, leave it blank.

**happened-time**:

Extract the timestamp when the issue occurred. If not mentioned, leave it blank.


### Run the submission

```bash
{{zai-deploy}} feedback submit --feedback "user feedback content" --context "conversation context summary" --code-type "javascript" --happened-time "2025-12-10 11:15:00" --request-id "the-request-id"
```

`--feedback` and `--context` are required. Leave out `--code-type`, `--happened-time` and `--request-id` when you have no value for them. `--request-id` must be a plain identifier: no spaces, `?`, `#`, `%`, `/` or `\`.

Values must not contain terminal control characters such as ANSI escape sequences. Newlines and tabs are fine in `--feedback` and `--context`. Remove any other control characters before submitting.

The command prints exactly one JSON object on stdout:

- `success: true`: the feedback was submitted. `platform` is `ZAI` or `ZHIPU`, and `data.response` is the server response.
- `success: false`: `error.code`, `error.message` and `error.hint` explain the failure. `INVALID_ARGUMENT` means the arguments were rejected before anything was sent. In that case you may fix the named argument and run the command one more time. For any other error, do not run it again.

### Return the result

Return to the caller:
- **Success**: the submission confirmation and the `platform` value.
- **Failure**: `error.message`, `error.hint` and the likely cause.
