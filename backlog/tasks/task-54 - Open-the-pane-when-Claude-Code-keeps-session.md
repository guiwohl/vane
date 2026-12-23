---
id: TASK-54
title: Open the pane when Claude Code keeps /session
status: Done
assignee: []
created_date: '2026-12-23T14:28:18Z'
updated_date: '2026-12-23T14:28:44Z'
field_updated_at:
  status: '2026-12-23T14:28:44.610Z'
  content: '2026-12-23T14:28:44.610Z'
labels: []
dependencies: []
ordinal: 54000
workflow_history:
  - at: '2026-12-23T14:28:18Z'
    status: To Do
  - at: '2026-12-23T14:28:44Z'
    from: To Do
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Newer Claude Code versions ship /session and refuse the name, which skipped the hook that registers /hud and opens the pane.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 /hud is registered and the pane opens when /session is refused
<!-- AC:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
A refused command name is logged and skipped, so /hud and the pane still start.
<!-- SECTION:FINAL_SUMMARY:END -->
