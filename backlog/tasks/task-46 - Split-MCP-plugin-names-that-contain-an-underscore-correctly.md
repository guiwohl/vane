---
id: TASK-46
title: Split MCP plugin names that contain an underscore correctly
status: Done
assignee: []
created_date: '2026-10-05T21:29:00Z'
updated_date: '2026-12-23T14:28:16Z'
field_updated_at:
  status: '2026-12-23T14:28:16.608Z'
  content: '2026-12-23T14:28:16.608Z'
labels: []
dependencies: []
type: bug
ordinal: 46000
workflow_history:
  - at: '2026-12-23T14:28:16Z'
    from: To Do
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Plugin names with _ are split into the wrong server and tool parts.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 A plugin name with _ gives the right server name
<!-- AC:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Installed plugin names decide where a plugin MCP name is split.
<!-- SECTION:FINAL_SUMMARY:END -->
