# user-auth Specification

## Purpose

Lets people create an account with a username and password, sign in, stay signed in
across page reloads, and sign out, giving every other chat feature a trusted user identity.

## Requirements

### Requirement: Registration
The system SHALL let a visitor create an account with a unique username and a password, and SHALL sign the new user in immediately by returning an access token and the public user profile.

#### Scenario: Successful registration
- **WHEN** a visitor submits a valid, unused username and a valid password
- **THEN** the system creates the account and returns an access token and the user's id and username

#### Scenario: Username already taken
- **WHEN** a visitor registers with a username that already exists, compared case-insensitively
- **THEN** the system rejects the request with a conflict error and does not create an account

### Requirement: Credential validation
The system MUST validate registration input on the server: usernames are 3-24 characters of letters, digits, `_` or `-`; passwords are 8-72 characters. The client SHALL apply the same rules before submitting.

#### Scenario: Invalid input rejected by server
- **WHEN** a request contains a 2-character username or a 5-character password
- **THEN** the system responds with a validation error describing each invalid field

#### Scenario: Invalid input caught by client
- **WHEN** the user types an invalid username or password in the form
- **THEN** the form shows the error and does not send the request

### Requirement: Login
The system SHALL sign in a user who presents a correct username and password by returning an access token and the public user profile.

#### Scenario: Correct credentials
- **WHEN** a user submits their username and correct password
- **THEN** the system returns an access token and the user's id and username

#### Scenario: Wrong credentials
- **WHEN** a user submits an unknown username or a wrong password
- **THEN** the system responds with the same generic "invalid credentials" error in both cases

### Requirement: Password storage
The system MUST store only a salted, slow hash of each password and MUST NOT return password data in any response.

#### Scenario: Hash at rest
- **WHEN** an account is created
- **THEN** the stored record contains a password hash and not the password itself

### Requirement: Session restore
The system SHALL expose an endpoint that returns the current user for a valid access token, and the client SHALL use it to restore the session after a page reload.

#### Scenario: Reload with valid token
- **WHEN** the user reloads the page while holding an unexpired token
- **THEN** the client restores the signed-in state without asking for credentials

#### Scenario: Reload with invalid or expired token
- **WHEN** the stored token is expired, malformed, or belongs to a user that no longer exists
- **THEN** the endpoint responds with an unauthorized error and the client shows the sign-in screen

### Requirement: Logout
The client SHALL let the user sign out, which discards the stored token and closes the real-time connection.

#### Scenario: Sign out
- **WHEN** the user clicks "Log out"
- **THEN** the token is removed, the real-time connection is closed, and the sign-in screen is shown

### Requirement: Brute-force throttling
The system MUST limit the rate of registration and login attempts per client address.

#### Scenario: Too many attempts
- **WHEN** a client exceeds the allowed number of auth requests within the time window
- **THEN** the system responds with a "too many requests" error until the window passes
