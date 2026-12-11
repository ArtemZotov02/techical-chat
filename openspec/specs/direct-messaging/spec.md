# direct-messaging Specification

## Purpose

Lets two users talk one-to-one: open a dialog from the online list, send messages that
show up instantly for both sides, see all their dialogs ordered by recent activity, and read the history.

## Requirements

### Requirement: Open dialog from online list
The client SHALL open a dialog with a user when that user is clicked in the online list: the existing dialog if there is one, otherwise an empty draft dialog that does not exist on the server yet.

#### Scenario: Existing dialog
- **WHEN** the user clicks an online user they already have a dialog with
- **THEN** that dialog opens with its message history

#### Scenario: No dialog yet
- **WHEN** the user clicks an online user they have never messaged
- **THEN** an empty dialog with that user opens and nothing is created on the server

### Requirement: Dialog created by first message
The system SHALL create the direct dialog between two users when the first message is sent, SHALL keep at most one direct dialog per pair of users, and SHALL add it to both participants' room lists in real time.

#### Scenario: First message
- **WHEN** user A sends the first message to user B
- **THEN** the dialog appears at the top of the room lists of A and of B (all their tabs) without a reload

#### Scenario: Simultaneous first messages
- **WHEN** A and B send each other a first message at the same moment
- **THEN** both messages end up in a single shared dialog

### Requirement: Message validation
The system MUST reject messages with an empty (after trimming) or longer than 2000-character body, messages to oneself, and messages to unknown users, and MUST report the reason to the sender.

#### Scenario: Empty message
- **WHEN** a client sends a whitespace-only message
- **THEN** the send is acknowledged with a validation error and nothing is stored or broadcast

### Requirement: Real-time delivery
The system SHALL deliver each stored message to every open connection of both participants.

#### Scenario: Recipient online
- **WHEN** A sends a message in an existing dialog with B
- **THEN** B's open dialog shows the message immediately, and every tab of A shows it too

### Requirement: Delivery acknowledgement and retry
The system SHALL acknowledge each send with either the stored message or an error. The client SHALL show a message as pending until it is acknowledged, as failed when it is rejected or not acknowledged within 10 seconds, and SHALL allow retrying a failed message.

#### Scenario: Acknowledged send
- **WHEN** the server stores a message
- **THEN** the sender's pending message becomes sent, using the server's id and timestamp

#### Scenario: Timeout
- **WHEN** no acknowledgement arrives within 10 seconds
- **THEN** the message is marked failed and offers a retry

### Requirement: Idempotent sends
The system MUST treat a re-sent message carrying the same client-generated id from the same sender as the same message, and MUST NOT store or broadcast it twice.

#### Scenario: Retry after lost acknowledgement
- **WHEN** a client retries a message whose first attempt was stored but whose acknowledgement was lost
- **THEN** the server acknowledges with the originally stored message and no duplicate appears

### Requirement: Rooms list
The client SHALL show the user's dialogs ordered by most recent activity, each with the peer's name, a preview of the last message, and the number of unread incoming messages since the dialog was last opened.

#### Scenario: Incoming message reorders list
- **WHEN** a new message arrives in a dialog that is not at the top
- **THEN** that dialog moves to the top, its preview shows the new message, and its unread counter increases unless the dialog is open

### Requirement: Message history
The system SHALL return a dialog's messages newest-page-first in pages of up to 50 only to participants of that dialog, and the client SHALL let the user load older pages.

#### Scenario: Non-participant
- **WHEN** a user requests the history of a dialog they are not part of
- **THEN** the request is rejected with a "forbidden" error

#### Scenario: Older messages
- **WHEN** the user asks for earlier messages in a dialog that has more than one page
- **THEN** the previous page is prepended without duplicating messages

### Requirement: State resync after reconnect
After a reconnect the client SHALL re-fetch its rooms list and the latest page of the open dialog, merging the results without duplicates.

#### Scenario: Messages received while offline
- **WHEN** messages were sent to the user while their client was disconnected
- **THEN** after reconnecting they appear in the rooms list and in the open dialog
