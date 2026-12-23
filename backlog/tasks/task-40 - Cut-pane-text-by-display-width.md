---
id: TASK-40
title: Cut pane text by display width
status: Done
assignee: []
created_date: '2026-10-05T21:29:00Z'
updated_date: '2026-12-23T14:28:13Z'
field_updated_at:
  status: '2026-12-23T14:28:13.765Z'
  content: '2026-12-23T14:28:13.765Z'
labels: []
dependencies: []
type: bug
ordinal: 40000
workflow_history:
  - at: '2026-12-23T14:28:13Z'
    from: To Do
    status: Done
    checked: {ac: [1]}
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
The Activity and Files tabs cut text by display width. The shared clip helper in pane-kit still cuts by string length, so wide characters overflow where it is used.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Clip cuts by cell width
<!-- AC:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
The shared pane clip cuts by cell width.
<!-- SECTION:FINAL_SUMMARY:END -->
