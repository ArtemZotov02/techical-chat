# realtime-connection Specification

## Purpose

Defines how a signed-in client opens, keeps and loses its real-time connection, so that
only authenticated users can send or receive real-time events and the UI stays honest about connectivity.

## Requirements

### Requirement: Authenticated handshake
The system MUST authenticate every real-time connection during the handshake using the same access token as the HTTP API, and MUST refuse the connection before any event is delivered if the token is missing, invalid, expired, or belongs to a deleted user.

#### Scenario: Valid token
- **WHEN** a client connects with a valid access token
- **THEN** the connection is accepted and associated with that user

#### Scenario: Missing or invalid token
- **WHEN** a client connects without a token or with an invalid one
- **THEN** the connection is refused with an `UNAUTHORIZED` error and the client receives no events

### Requirement: Token expiry on open connections
The system MUST close a real-time connection when the access token it was opened with expires.

#### Scenario: Token expires while connected
- **WHEN** the token's expiry time passes while the socket is open
- **THEN** the server disconnects the socket, and the client's next connection attempt is refused and the user is sent to the sign-in screen

### Requirement: Multiple connections per user
The system SHALL allow the same user to hold several simultaneous connections (for example, several browser tabs), and every connection of that user SHALL receive the events addressed to the user.

#### Scenario: Two tabs
- **WHEN** a user is connected from two tabs and an event is addressed to that user
- **THEN** both tabs receive it

### Requirement: Automatic reconnect and resync
The client SHALL reconnect automatically after a network interruption, SHALL show the current connection state, and SHALL re-fetch server state after each successful (re)connect so the UI matches the server.

#### Scenario: Temporary network loss
- **WHEN** the connection drops and the network comes back
- **THEN** the client shows a "reconnecting" state, reconnects without user action, and refreshes its lists

#### Scenario: Reconnect refused
- **WHEN** a reconnect attempt is refused as unauthorized
- **THEN** the client signs the user out instead of retrying
