# Data Inventory

What personal data the Reference Model Explorer holds (CN-242).

| Where | What | Why |
| --- | --- | --- |
| `data/proposals.json` (GitMISMO/reference-model-data) | Each proposal's author: sign-in email and name (`createdBy`, `createdByName`), who last changed it (`updatedBy`, `updatedByName`), who withdrew it (`archivedBy`), and names in its short history (`log`) | Saves record who made them (BUILD-STANDARDS.md) |
| `data/errors.json` | No personal data: message, place in the code, counts and times only | Page errors for System Health and the Failure Watcher |
| `model/model-index.json`, `model/model-<n>.json` | No personal data: MISMO's model only | |

**Activity:** a person is active while they have a proposal that isn't withdrawn, or changed one in the last year.
**Retention:** under MISMO's personal-data rule (DATA-RETENTION.md in mismo-connections), a withdrawn proposal's
names can be cleared once its author has been inactive for the rule's period; the proposal itself stays.
