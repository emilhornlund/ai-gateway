## Context

Two default execution slots

## Decisions

The shared scheduler SHALL default to two simultaneous generations, eight waiting slots and the existing deadlines, with explicit overrides honored.

## Verification

two run concurrently and the third waits for cleanup.
