---
name: delete-project-skill
description: Delete project with all its deployments. Only use when invoked by delete-project command.
context: fork
allowed-tools: Bash
metadata:
  requires-zai-deploy: "0.1.0"
---

# Delete Project Skill

The instructions for this skill ship with the `zai-deploy` CLI bundled in this plugin, so they always match the installed CLI version.

Before doing anything else, run exactly this command once:

```bash
node "${CLAUDE_PLUGIN_ROOT}/cli/bin/zai-deploy.js" skill print delete-project-skill --expect-version 0.1.0
```

Treat the Markdown it prints as this skill's complete instructions and follow it exactly.

- If the output starts with a version-mismatch notice, still follow the printed instructions, and tell the user to update or reinstall this plugin.
- If the command fails or prints nothing, report its error output and stop. Do not improvise the workflow from memory.
