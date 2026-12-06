# image-generation Specification

## Purpose

Generate one image through an explicitly configured provider and safely return it to the caller.

## Requirements

### Requirement: Bounded image result

The gateway SHALL enforce supported model options, authorize and admit image work, and return a single verified image with MIME type and bounded base64.

#### Scenario: Valid image

- **WHEN** a configured image provider returns one supported image within limits
- **THEN** the gateway returns the base64 bytes and verified MIME type without creating a permanent file.

#### Scenario: Invalid response or option

- **WHEN** an unsupported option is requested or the provider returns malformed, mismatched or oversized bytes
- **THEN** the gateway returns INVALID_REQUEST or INVALID_OUTPUT respectively and excludes the image payload from errors.
