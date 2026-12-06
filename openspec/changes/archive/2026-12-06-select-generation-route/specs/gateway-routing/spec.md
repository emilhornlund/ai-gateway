## ADDED Requirements

### Requirement: Select an allowed generation route

Text and structured operations SHALL support a single configured route or a nonempty list of distinct provider/model pairs and advertise each authorized choice with its reasoning efforts. When multiple choices exist the request SHALL name the exact configured pair. A request SHALL execute only its selected route.

#### Scenario: Explicit request with effort

- **WHEN** a caller supplies a configured pair and an allowed reasoning effort
- **THEN** the gateway sends that model and effort to the selected provider.

#### Scenario: Invalid or ambiguous request

- **WHEN** the selection is incomplete, unknown or ambiguous, or the effort is disallowed by the selected route
- **THEN** the gateway returns INVALID_REQUEST before calling a provider.

#### Scenario: Existing configuration

- **WHEN** an operation has one route and the request omits selection
- **THEN** that route handles the request.

#### Scenario: Selected provider unavailable

- **WHEN** the selected provider fails readiness
- **THEN** generation fails without trying another configured route.
