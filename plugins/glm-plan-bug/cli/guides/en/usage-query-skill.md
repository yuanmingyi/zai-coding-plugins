# Usage Query Skill

Run the usage query and return the result.

## Critical constraint

**Run the command exactly once.** Whether it succeeds or fails, run it once and return the outcome.

## Execution

### Run the query

```bash
{{zai-deploy}} usage
```

The command prints exactly one JSON object on stdout:

- `success: true`: `platform` is `ZAI` or `ZHIPU`. `data.modelUsage`, `data.toolUsage` and `data.quotaLimit` hold the usage payloads, and `data.window` gives the queried time range.
- `success: false`: `error.code`, `error.message` and `error.hint` explain the failure. For example, `AUTH_TOKEN_MISSING`, `BASE_URL_MISSING` or `UNSUPPORTED_BASE_URL` mean the environment is not configured, and `API_ERROR` or `NETWORK_ERROR` mean the request failed.

A non-zero exit code always comes with that JSON object. Read the JSON; do not run the command again.

### Return the result

Return to the caller:
- **Success**: the `platform` value and the usage payload (`data`).
- **Failure**: `error.message`, `error.hint` and the likely cause.
