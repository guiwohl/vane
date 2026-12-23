---
id: TASK-53
title: Support Windows
status: Done
assignee: []
created_date: '2026-12-23T14:28:17Z'
updated_date: '2026-12-23T14:28:43Z'
field_updated_at:
  status: '2026-12-23T14:28:43.940Z'
  content: '2026-12-23T14:28:43.940Z'
labels: []
dependencies: []
ordinal: 53000
workflow_history:
  - at: '2026-12-23T14:28:17Z'
    status: To Do
  - at: '2026-12-23T14:28:43Z'
    from: To Do
    status: Done
    checked: {ac: [1, 2, 3]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The installer, the paths and the colour lookup only worked on Linux and macOS.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 install.ps1 installs, updates and removes the mod with the same checks as install.sh
- [x] #2 Paths, links, branches and project settings work with drive letters and backslashes
- [x] #3 The session colour is found without grep
<!-- AC:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
install.ps1 added; paths, links and the colour lookup work on Windows.
<!-- SECTION:FINAL_SUMMARY:END -->
