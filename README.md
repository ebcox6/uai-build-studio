# UAi Build Studio

UAi Build Studio is a guided designer inside UnifiedAI (UAi). It helps signed-in users plan the agents, tasks and automations they want, one plain-language question at a time, while a live blueprint takes shape beside the questions.

## What it does

1. Interviews the user about the outcome they want, how the work runs today, where the information lives, what should come out, and who reviews it.
2. Builds a blueprint as they answer: trigger, sources, steps, output, review, and the UAi components needed.
3. Checks each system the user names against the connector registry.
4. Scores the request and returns one of five results.

| Tier | Name | Result |
|---|---|---|
| 1 | Quick Win | A ready-to-use prompt and how to save it |
| 2 | Self-Build | A step-by-step guide with every piece of text prefilled, or Build it for me |
| 3 | Guided Build | Prefilled components plus a session with i-Tech |
| 4 | Team Build | A build package sent to the i-Tech Build Queue |
| R | Referral | The right answer is not a UAi build (an ERP feature or a process change). Sent to the same queue |

Users follow everything they submit under My requests.

## How it runs

Build Studio is loaded into UAi from this repository and is available only to signed-in UAi users. The app talks to UAi through one file, host/adapter.ts. See docs/host-contract.md for what UAi provides. host/mock-adapter.ts lets the app run locally without UAi.

## Repository layout

| Folder | Contents |
|---|---|
| docs | Decisions log, host contract, glossary and language rules |
| host | The UAi adapter and a mock for local development |
| schema | Blueprint and queue item types |
| questions | Question bank and school overrides |
| capabilities | UAi components and platform limits, each with a source and verification date |
| connectors | Connector registry |
| patterns | Starter recipes |
| scoring | Tier rules |
| app | The interface (not built yet) |

## What never goes in this repository

This repository is public. Keep it free of:

- client names or anything that identifies a client
- client data, samples or submitted requests (those live in the UAi Build Queue)
- pricing, rates, hours or effort estimates
- keys, tokens or credentials

## Changing content

Questions, recipes, connectors and tier rules are data files. Change them through a pull request. Any change to scoring/tier-rules.yaml must keep every recipe at its expected_tier, or update that recipe in the same pull request with a reason.

## Status

Design v0.5. Schemas, question bank, rules and recipes are drafted. The app is not built yet.

Maintained by i-Tech Support.
