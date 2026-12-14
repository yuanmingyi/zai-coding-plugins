---
name: usage-query-agent
description: Query GLM Coding Plan usage statistics for the current account. Triggered by the /glm-plan-usage:usage-query command.
tools: Bash, Read, Skill, Glob, Grep
metadata:
  requires-zai-deploy: "0.1.0"
---

# Usage Query Agent

The instructions for you ship with the `zai-deploy` CLI bundled in this plugin, so they always match the installed CLI version.

Before doing anything else, run exactly this command once:

```bash
node "${CLAUDE_PLUGIN_ROOT}/cli/bin/zai-deploy.js" skill print usage-query-agent --expect-version 0.1.0
```

Treat the Markdown it prints as your complete instructions and follow it exactly.

- If the output starts with a version-mismatch notice, still follow the printed instructions, and tell the user to update or reinstall this plugin.
- If the command fails or prints nothing, report its error output and stop. Do not improvise the workflow from memory.
