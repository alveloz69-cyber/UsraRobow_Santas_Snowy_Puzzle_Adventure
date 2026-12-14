-- Santa's Snowy Puzzle Adventure
-- MySQL Database Schema

-- Player accounts and preferences
CREATE TABLE IF NOT EXISTS puzzle_users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(40) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    night_mode TINYINT(1) NOT NULL DEFAULT 0,
    music TINYINT(1) NOT NULL DEFAULT 0,
    magic_balance INT NOT NULL DEFAULT 0,
    story_progress INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Game sessions and puzzle results
CREATE TABLE IF NOT EXISTS puzzle_runs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    session_id VARCHAR(80) NOT NULL UNIQUE,
    user_id INT NOT NULL,
    mode VARCHAR(40) NOT NULL,
    board_size INT NOT NULL,
    starting_board TEXT NOT NULL,
    difficulty VARCHAR(20) NOT NULL,
    shuffle_steps INT NOT NULL,
    solution_path MEDIUMTEXT,
    assisted TINYINT(1) NOT NULL DEFAULT 0,
    hints_used INT NOT NULL DEFAULT 0,
    moves INT NOT NULL DEFAULT 0,
    time_seconds INT NOT NULL DEFAULT 0,
    status ENUM(
        'in_progress',
        'completed',
        'abandoned'
    ) NOT NULL DEFAULT 'in_progress',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    finished_at DATETIME DEFAULT NULL,

    FOREIGN KEY (user_id)
        REFERENCES puzzle_users(id)
        ON DELETE CASCADE,

    INDEX rankings (
        mode,
        board_size,
        difficulty,
        assisted,
        status,
        moves,
        time_seconds
    ),

    INDEX player_history (
        user_id,
        status,
        finished_at,
        id
    )
);

-- Player gift inventory
CREATE TABLE IF NOT EXISTS puzzle_gifts (
    user_id INT NOT NULL,
    gift VARCHAR(100) NOT NULL,
    earned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (user_id, gift),

    FOREIGN KEY (user_id)
        REFERENCES puzzle_users(id)
        ON DELETE CASCADE
);
