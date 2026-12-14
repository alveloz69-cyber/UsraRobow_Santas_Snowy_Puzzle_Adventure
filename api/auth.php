<?php
require_once 'db.php';

$data = inputData();
$action = $data['action'] ?? '';
$db = database();

// Register or log in a player
if ($action === 'register' || $action === 'login') {

    $username = trim($data['username'] ?? '');
    $password = $data['password'] ?? '';

    if (!preg_match('/^[a-zA-Z0-9_]{3,40}$/', $username)) {
        fail('Username must be 3-40 letters, numbers or underscores.');
    }

    if (!is_string($password) || strlen($password) > 72) {
        fail('Invalid password.');
    }

    if ($action === 'register') {

        if (strlen($password) < 8) {
            fail('Password must be at least 8 characters.');
        }

        $passwordHash = password_hash($password, PASSWORD_DEFAULT);

        try {
            $stmt = query(
                $db,
                "INSERT INTO puzzle_users (username, password_hash)
                 VALUES (?, ?)",
                'ss',
                $username,
                $passwordHash
            );

            $id = $db->insert_id;
            $stmt->close();

        } catch (mysqli_sql_exception $e) {

            if ($e->getCode() == 1062) {
                fail('Username already exists.', 409);
            }

            throw $e;
        }

    } else {

        $users = rows(
            $db,
            "SELECT id, password_hash
             FROM puzzle_users
             WHERE username = ?",
            's',
            $username
        );

        if (empty($users) ||
            !password_verify($password, $users[0]['password_hash'])) {
            fail('Incorrect username or password.', 401);
        }

        $id = $users[0]['id'];
    }

    session_regenerate_id(true);
    $_SESSION['playerId'] = (int)$id;

    reply([
        'success' => true,
        'playerId' => (int)$id,
        'username' => $username
    ]);
}

// Log out
if ($action === 'logout') {

    $_SESSION = [];
    session_destroy();

    reply([
        'success' => true,
        'message' => 'Logged out successfully.'
    ]);
}

$id = playerId();

// Save player preferences
if ($action === 'preferences') {

    $nightMode = $data['nightMode'] ?? null;
    $music = $data['music'] ?? null;

    if (!is_bool($nightMode) || !is_bool($music)) {
        fail('Invalid preferences.');
    }

    $stmt = query(
        $db,
        "UPDATE puzzle_users
         SET night_mode = ?, music = ?
         WHERE id = ?",
        'iii',
        (int)$nightMode,
        (int)$music,
        $id
    );

    $stmt->close();

    reply([
        'success' => true,
        'nightMode' => $nightMode,
        'music' => $music
    ]);
}

// Get player profile and rewards
if ($action === 'profile') {

    $users = rows(
        $db,
        "SELECT id, username, night_mode, music,
                magic_balance, story_progress
         FROM puzzle_users
         WHERE id = ?",
        'i',
        $id
    );

    if (empty($users)) {
        fail('Player not found.', 404);
    }

    $user = $users[0];

    $gifts = rows(
        $db,
        "SELECT gift, earned_at
         FROM puzzle_gifts
         WHERE user_id = ?
         ORDER BY earned_at",
        'i',
        $id
    );

    reply([
        'success' => true,
        'playerId' => (int)$user['id'],
        'username' => $user['username'],
        'nightMode' => (bool)$user['night_mode'],
        'music' => (bool)$user['music'],
        'magicBalance' => (int)$user['magic_balance'],
        'storyProgress' => (int)$user['story_progress'],
        'gifts' => $gifts
    ]);
}

fail('Invalid action.');
