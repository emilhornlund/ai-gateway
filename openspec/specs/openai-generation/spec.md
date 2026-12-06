# openai-generation Specification

## Purpose

Offer optional paid text and structured generation through a separately configured OpenAI API account.

## Requirements

### Requirement: Explicitly billed Responses API

The gateway SHALL require explicit routing and billing opt-in, enforce bounded generation, and return only completed supported results.

#### Scenario: Key missing

- **WHEN** a required explicitly enabled OpenAI route has no key
- **THEN** local readiness fails without an upstream call.

#### Scenario: Completed or failed response

- **WHEN** the adapter receives a completed answer, refusal, incomplete response, quota or auth error
- **THEN** it maps the result or safe error to the gateway contract without fallback or automatic retries.
