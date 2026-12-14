<?php
require_once 'db.php';

$data = inputData();
$action = $data['action'] ?? '';
$conn = database();

// Register or log in a player
if ($action === 'register' || $action === 'login') {

    $username = $data['username'] ?? null;
    $password = $data['password'] ?? null;

    if (!is_string($username) ||
        !preg_match('/^[A-Za-z0-9_]{3,40}$/', $username) ||
        !is_string($password) ||
        strlen($password) > 72) {

        fail('Invalid credentials.');
    }

    // Create a new account
    if ($action === 'register') {

        $email = $data['email'] ?? null;

        if (!is_string($email) ||
            strlen($email) > 254 ||
            !filter_var($email, FILTER_VALIDATE_EMAIL) ||
            strlen($password) < 8) {

            fail('Valid email and password of at least 8 characters required.');
        }

        $passwordHash = password_hash(
            $password, PASSWORD_DEFAULT
        );

        try {
            query(
                $conn,
                'INSERT INTO puzzle_users
                (username, email, password_hash)
                VALUES (?, ?, ?)',
                'sss',
                $username,
                $email,
                $passwordHash
            )->close();

        } catch (mysqli_sql_exception $e) {

            if ($e->getCode() === 1062) {
                fail('Account already exists.', 409);
            }

            throw $e;
        }
    }

    // Find the player
    $user = rows(
        $conn,
        'SELECT id, password_hash
         FROM puzzle_users
         WHERE username = ?',
        's',
        $username
    )[0] ?? null;

    // Verify the password
    if (!$user ||
        !password_verify($password, $user['password_hash'])) {

        fail('Incorrect login.', 401);
    }

    session_regenerate_id(true);

    $_SESSION['playerId'] = (int) $user['id'];

} elseif ($action === 'logout') {

    $_SESSION = [];
    session_destroy();

    reply(['success' => true]);

} elseif ($action === 'preferences') {

    // Save the player's theme and music preferences
    if (!is_bool($data['nightMode'] ?? null) ||
        !is_bool($data['music'] ?? null)) {

        fail('Invalid preferences.');
    }

    query(
        $conn,
        'UPDATE puzzle_users
         SET night_mode = ?, music = ?
         WHERE id = ?',
        'iii',
        (int) $data['nightMode'],
        (int) $data['music'],
        playerId()
    )->close();

} elseif ($action !== 'profile') {

    fail('Unknown action.');
}

// Retrieve the player's profile
$id = playerId();

$user = rows(
    $conn,
    'SELECT id, username, email, night_mode,
            music, magic_balance, story_progress
     FROM puzzle_users
     WHERE id = ?',
    'i',
    $id
)[0] ?? null;

if (!$user) {
    fail('Account not found.', 401);
}

// Retrieve earned gifts
$gifts = rows(
    $conn,
    'SELECT gift, earned_at
     FROM puzzle_gifts
     WHERE user_id = ?
     ORDER BY gift',
    'i',
    $id
);

reply([
    'success' => true,
    'playerId' => $id,
    'username' => $user['username'],
    'email' => $user['email'],
    'nightMode' => (bool) $user['night_mode'],
    'music' => (bool) $user['music'],
    'magicBalance' => (int) $user['magic_balance'],
    'storyProgress' => (int) $user['story_progress'],
    'gifts' => $gifts
]);
