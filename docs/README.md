# Fermentry documentation

The docs follow the [Diátaxis](https://diataxis.fr/) framework: pick the section that matches what you
need right now.

| If you want to…                     | Read                                                                        | Kind        |
| ----------------------------------- | --------------------------------------------------------------------------- | ----------- |
| Learn Fermentry by doing            | [Tutorial: your first batch](TUTORIAL.md)                                   | Tutorial    |
| Get a specific job done             | [How-to guides](HOW-TO.md)                                                  | How-to      |
| Look up an endpoint, field or table | [REST API](API.md) · [openapi.yaml](openapi.yaml) · [Database](DATABASE.md) | Reference   |
| Understand how it works and why     | [Architecture](ARCHITECTURE.md) · [Decision records](adr/README.md)         | Explanation |

## Diagrams

Sources are Mermaid files in [diagrams/](diagrams), rendered to SVG next to them (GitHub also renders
the Mermaid blocks embedded in the docs).

| Diagram                        | Source                                                      | Rendered                                                    |
| ------------------------------ | ----------------------------------------------------------- | ----------------------------------------------------------- |
| Entity-relationship            | [erd.mmd](diagrams/erd.mmd)                                 | [erd.svg](diagrams/erd.svg)                                 |
| Data flow, level 0             | [dfd-level0.mmd](diagrams/dfd-level0.mmd)                   | [dfd-level0.svg](diagrams/dfd-level0.svg)                   |
| Data flow, level 1             | [dfd-level1.mmd](diagrams/dfd-level1.mmd)                   | [dfd-level1.svg](diagrams/dfd-level1.svg)                   |
| C4 context                     | [c4-context.mmd](diagrams/c4-context.mmd)                   | [c4-context.svg](diagrams/c4-context.svg)                   |
| C4 containers                  | [c4-container.mmd](diagrams/c4-container.mmd)               | [c4-container.svg](diagrams/c4-container.svg)               |
| C4 components                  | [c4-component.mmd](diagrams/c4-component.mmd)               | [c4-component.svg](diagrams/c4-component.svg)               |
| Sequence: sign-in and sessions | [sequence-auth.mmd](diagrams/sequence-auth.mmd)             | [sequence-auth.svg](diagrams/sequence-auth.svg)             |
| Sequence: planning a batch     | [sequence-plan-batch.mmd](diagrams/sequence-plan-batch.mmd) | [sequence-plan-batch.svg](diagrams/sequence-plan-batch.svg) |
| Sequence: a status transition  | [sequence-transition.mmd](diagrams/sequence-transition.mmd) | [sequence-transition.svg](diagrams/sequence-transition.svg) |
| State: batch lifecycle         | [state-batch.mmd](diagrams/state-batch.mmd)                 | [state-batch.svg](diagrams/state-batch.svg)                 |
| Deployment                     | [deployment.mmd](diagrams/deployment.mmd)                   | [deployment.svg](diagrams/deployment.svg)                   |

Re-render after editing a source (Mermaid CLI installed outside the repository):

```bash
npx -p @mermaid-js/mermaid-cli mmdc -i docs/diagrams/erd.mmd -o docs/diagrams/erd.svg -b white -t neutral
```

## Screenshots

[screenshots/](screenshots) holds the images used in the main README, taken with Playwright from the
seeded demo.
