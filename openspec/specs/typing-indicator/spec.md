# typing-indicator Specification

## Purpose

Tells a user that the other participant of the open dialog is currently typing, and makes
sure the hint goes away promptly when typing stops.

## Requirements

### Requirement: Typing notification
While a user types in a dialog, the system SHALL show the other participant "<username> is typing..." in that dialog.

#### Scenario: Peer types
- **WHEN** A types in the dialog with B and B has that dialog open
- **THEN** B sees "A is typing..."

#### Scenario: Not shown to the typist
- **WHEN** A types in one tab
- **THEN** A's own tabs do not show a typing indicator for A

### Requirement: Typing indicator clears
The indicator SHALL disappear when the typist sends the message, stops typing for 3 seconds, clears the input, switches dialogs, or disconnects, and in any case no later than 6 seconds after the last typing signal.

#### Scenario: Message sent
- **WHEN** A sends the message
- **THEN** B's indicator disappears

#### Scenario: Typist goes silent or disconnects
- **WHEN** A stops typing or loses connection without an explicit stop
- **THEN** B's indicator disappears by itself within 6 seconds

### Requirement: Typing limited to participants
The system MUST forward typing signals only to participants of a dialog the sender belongs to, and MUST ignore signals for other dialogs.

#### Scenario: Foreign dialog
- **WHEN** a client sends a typing signal for a dialog it is not part of
- **THEN** nothing is forwarded
