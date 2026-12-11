# presence Specification

## Purpose

Shows every signed-in user which other users are online right now, and keeps that list
correct as people connect, disconnect, open several tabs or briefly lose the network.

## Requirements

### Requirement: Online list on connect
The system SHALL send a newly connected client the full list of currently online users.

#### Scenario: Initial list
- **WHEN** a user's client connects
- **THEN** it receives the list of all users who have at least one open connection, and shows everyone except the user themself

### Requirement: Live presence updates
The system SHALL notify all connected clients when a user comes online and when a user goes offline.

#### Scenario: User comes online
- **WHEN** a user with no open connections connects
- **THEN** every other connected client adds that user to its online list without a page reload

#### Scenario: User goes offline
- **WHEN** a user's last open connection closes
- **THEN** every other connected client removes that user from its online list

### Requirement: Presence counts connections, not tabs
A user SHALL be considered online while at least one of their connections is open.

#### Scenario: One of two tabs closed
- **WHEN** a user with two open tabs closes one of them
- **THEN** the user stays in other users' online lists

### Requirement: Reconnect grace period
The system SHALL wait a short grace period (default 2 seconds) after a user's last connection closes before announcing them offline, and SHALL NOT announce them offline if they reconnect within it.

#### Scenario: Page reload
- **WHEN** a user reloads the page and reconnects within the grace period
- **THEN** other users do not see them go offline

### Requirement: Presence resync after reconnect
A client SHALL replace its online list with the fresh list received after every (re)connect.

#### Scenario: Missed events while offline
- **WHEN** a client was disconnected while other users came and went
- **THEN** after reconnecting its online list matches the server's current state
